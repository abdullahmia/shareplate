import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ContactInquiryInput } from '@shareplate/validations';
import { escapeHtml } from '../../common/utils/html.util';
import { loadEnvConfig } from '../../config/env.config';
import { DatabaseService } from '../../database/database.service';
import {
  EMAIL_CHANNEL,
  type EmailChannel,
  type EmailMessage,
  maskEmail,
} from '../notifications/channels/notification-channels';

interface ContactInquiryRow {
  id: string;
  created_at: Date | string;
}

export interface ContactInquiryReceipt {
  id: string;
  createdAt: string;
}

/** Keeps a user-written value on one line, so it cannot add lines to an email subject. */
const singleLine = (value: string) => value.replace(/[\r\n]+/g, ' ').trim();

/**
 * Public Contact page inquiries (FR-58): each one is saved first, then forwarded to the
 * support inbox. The saved row is the source of truth, so a failed email never loses an
 * inquiry or fails the request; support still finds it in `contact_inquiries`.
 */
@Injectable()
export class ContactService {
  private readonly logger = new Logger(ContactService.name);
  private readonly supportEmail: string;

  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(EMAIL_CHANNEL) private readonly emailChannel: EmailChannel,
  ) {
    this.supportEmail = loadEnvConfig().SUPPORT_EMAIL;
  }

  async createInquiry(input: ContactInquiryInput): Promise<ContactInquiryReceipt> {
    const { rows } = await this.databaseService.query<ContactInquiryRow>(
      `INSERT INTO public.contact_inquiries (name, email, phone, subject, message)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, created_at`,
      [input.name, input.email, input.phone ?? null, input.subject, input.message],
    );
    const row = rows[0]!;

    try {
      await this.emailChannel.send(this.buildSupportEmail(row.id, input));
    } catch (error) {
      this.logger.error(
        `Contact inquiry ${row.id} from ${maskEmail(input.email)} was saved but not emailed to support: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    return { id: row.id, createdAt: new Date(row.created_at).toISOString() };
  }

  private buildSupportEmail(inquiryId: string, input: ContactInquiryInput): EmailMessage {
    const fields: [string, string][] = [
      ['Name', input.name],
      ['Email', input.email],
      ['Phone', input.phone ?? '—'],
      ['Subject', input.subject],
    ];
    const text = [
      ...fields.map(([label, value]) => `${label}: ${value}`),
      '',
      input.message,
      '',
      `Inquiry ID: ${inquiryId}`,
    ].join('\n');
    const rowsHtml = fields
      .map(
        ([label, value]) =>
          `<tr><th align="left" style="padding:2px 12px 2px 0">${label}</th><td>${escapeHtml(value)}</td></tr>`,
      )
      .join('');
    const html = `<div style="font-family:system-ui,sans-serif;color:#0f172a;max-width:560px">
<h1 style="font-size:18px">New contact inquiry</h1>
<table style="font-size:14px;border-collapse:collapse">${rowsHtml}</table>
<p style="font-size:15px;line-height:1.5;white-space:pre-wrap">${escapeHtml(input.message)}</p>
<p style="font-size:12px;color:#64748b">Inquiry ID: ${inquiryId}</p>
</div>`;

    return {
      to: this.supportEmail,
      subject: `[Shareplat contact] ${singleLine(input.subject)}`,
      text,
      html,
      replyTo: input.email,
    };
  }
}

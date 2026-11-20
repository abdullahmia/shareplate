import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  defaultNotificationChannels,
  type NotificationChannel,
  type NotificationEventType,
  SMS_ELIGIBLE_EVENTS,
} from '@shareplate/common';
import { loadEnvConfig } from '../../config/env.config';
import { DatabaseService } from '../../database/database.service';
import {
  EMAIL_CHANNEL,
  type EmailChannel,
  SMS_CHANNEL,
  type SmsChannel,
} from './channels/notification-channels';

interface PendingDelivery {
  id: string;
  event_type: NotificationEventType;
  title_en: string;
  title_bn: string;
  body_en: string;
  body_bn: string;
  reference_type: string | null;
  reference_id: string | null;
  email: string | null;
  phone: string | null;
  language: string | null;
  user_status: string;
  pref_email: boolean | null;
  pref_sms: boolean | null;
}

/** Notifications per delivery batch. */
const DELIVERY_BATCH_SIZE = 50;

/** Older notifications are not sent by email or SMS any more; they stay in-app. */
const MAX_DELIVERY_AGE = '1 day';

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

/**
 * Sends email and SMS for new in-app notifications (FR-38, FR-39), following each user's
 * per-event channel preferences or the defaults (FR-42). Notifications are written in-app by
 * the transaction that caused them; this worker claims committed rows afterwards, so a
 * rolled-back change never sends anything. Claiming is atomic, so several API instances never
 * send the same notification twice; a crash mid-batch skips (rather than repeats) delivery.
 */
@Injectable()
export class NotificationDeliveryService {
  private readonly logger = new Logger(NotificationDeliveryService.name);
  private readonly webAppUrl = loadEnvConfig().WEB_APP_URL.replace(/\/$/, '');

  constructor(
    private readonly databaseService: DatabaseService,
    @Inject(EMAIL_CHANNEL) private readonly email: EmailChannel,
    @Inject(SMS_CHANNEL) private readonly sms: SmsChannel,
  ) {}

  /** Delivers every pending notification; returns how many were processed. */
  async deliverPending(): Promise<number> {
    let total = 0;
    for (;;) {
      const batch = await this.claimBatch();
      if (batch.length === 0) break;

      const dispatched = await Promise.all(batch.map((row) => this.deliver(row)));
      await this.databaseService.query(
        `UPDATE public.notifications n
         SET channels_dispatched = d.channels
         FROM (
           SELECT unnest($1::uuid[]) AS id, string_to_array(unnest($2::text[]), ',') AS channels
         ) AS d
         WHERE n.id = d.id`,
        [batch.map((row) => row.id), dispatched.map((channels) => channels.join(','))],
      );

      total += batch.length;
      if (batch.length < DELIVERY_BATCH_SIZE) break;
    }
    return total;
  }

  private async claimBatch(): Promise<PendingDelivery[]> {
    const result = await this.databaseService.query<PendingDelivery>(
      `WITH due AS (
         SELECT id FROM public.notifications
         WHERE delivery_attempted_at IS NULL AND sent_at > NOW() - $2::interval
         ORDER BY sent_at
         LIMIT $1
         FOR UPDATE SKIP LOCKED
       ), claimed AS (
         UPDATE public.notifications n
         SET delivery_attempted_at = NOW()
         FROM due
         WHERE n.id = due.id
         RETURNING n.id, n.user_id, n.event_type, n.title_en, n.title_bn, n.body_en, n.body_bn,
           n.reference_type, n.reference_id
       )
       SELECT c.id, c.event_type, c.title_en, c.title_bn, c.body_en, c.body_bn,
         c.reference_type, c.reference_id, u.email, u.phone, u.language,
         u.status AS user_status, p.email AS pref_email, p.sms AS pref_sms
       FROM claimed c
       JOIN public.users u ON u.id = c.user_id
       LEFT JOIN public.notification_preferences p
         ON p.user_id = c.user_id AND p.event_type = c.event_type`,
      [DELIVERY_BATCH_SIZE, MAX_DELIVERY_AGE],
    );
    return result.rows;
  }

  /** Sends one notification on its enabled channels; returns the channels that succeeded. */
  private async deliver(row: PendingDelivery): Promise<NotificationChannel[]> {
    const channels: NotificationChannel[] = ['in_app'];
    // A suspended or banned user cannot sign in, so moderation notices still go by email
    if (row.user_status !== 'active' && row.event_type !== 'moderation_warning') return channels;

    const defaults = defaultNotificationChannels(row.event_type);
    const wantsEmail = row.pref_email ?? defaults.email;
    const wantsSms = SMS_ELIGIBLE_EVENTS.includes(row.event_type) && (row.pref_sms ?? defaults.sms);
    const bn = row.language === 'bn';
    const title = bn ? row.title_bn : row.title_en;
    const body = bn ? row.body_bn : row.body_en;
    const link = this.linkFor(row);

    if (wantsEmail && row.email) {
      try {
        await this.email.send({
          to: row.email,
          subject: title,
          text: `${body}${link ? `\n\n${link}` : ''}\n\nShareplate`,
          html: this.renderEmail(title, body, link, bn),
        });
        channels.push('email');
      } catch (error) {
        this.logger.warn(`Email for notification ${row.id} failed: ${(error as Error).message}`);
      }
    }

    if (wantsSms && row.phone) {
      try {
        await this.sms.send({ to: row.phone, text: `Shareplate: ${body}`.slice(0, 320) });
        channels.push('sms');
      } catch (error) {
        this.logger.warn(`SMS for notification ${row.id} failed: ${(error as Error).message}`);
      }
    }

    return channels;
  }

  private linkFor(row: Pick<PendingDelivery, 'reference_type' | 'reference_id'>): string | null {
    if (!row.reference_id) return `${this.webAppUrl}/notifications`;
    if (row.reference_type === 'claim') return `${this.webAppUrl}/claims/${row.reference_id}`;
    if (row.reference_type === 'listing') return `${this.webAppUrl}/listings/${row.reference_id}`;
    if (row.reference_type === 'organization') return `${this.webAppUrl}/verification`;
    return `${this.webAppUrl}/notifications`;
  }

  private renderEmail(title: string, body: string, link: string | null, bn: boolean): string {
    const button = link
      ? `<p style="margin:24px 0"><a href="${escapeHtml(link)}" style="background:#059669;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:600">${bn ? 'খুলুন' : 'Open Shareplate'}</a></p>`
      : '';
    return `<!doctype html><html lang="${bn ? 'bn' : 'en'}"><body style="font-family:Arial,sans-serif;color:#0f172a;max-width:560px;margin:0 auto;padding:24px">
<p style="color:#059669;font-weight:700;font-size:18px">Shareplate</p>
<h1 style="font-size:20px">${escapeHtml(title)}</h1>
<p style="font-size:15px;line-height:1.5">${escapeHtml(body)}</p>
${button}
<p style="color:#64748b;font-size:12px">${bn ? 'নোটিফিকেশন সেটিংস থেকে ইমেইল বন্ধ করতে পারেন।' : 'You can turn these emails off in your notification settings.'}</p>
</body></html>`;
  }
}

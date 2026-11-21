import { Logger } from '@nestjs/common';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Where replies go instead of the sender, e.g. the person who wrote to support. */
  replyTo?: string;
}

export interface SmsMessage {
  to: string;
  text: string;
}

/** Sends one email; throws when the provider rejects it (FR-38). */
export interface EmailChannel {
  send(message: EmailMessage): Promise<void>;
}

/** Sends one SMS; throws when the gateway rejects it (FR-39). */
export interface SmsChannel {
  send(message: SmsMessage): Promise<void>;
}

export const EMAIL_CHANNEL = Symbol('EMAIL_CHANNEL');
export const SMS_CHANNEL = Symbol('SMS_CHANNEL');

/** `a***@example.com`, so logs never hold a full address. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

/** `+880******1111`, so logs never hold a full number. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return `${phone.trim().startsWith('+') ? '+' : ''}${digits.slice(0, 3)}******${digits.slice(-4)}`;
}

/** Development email channel: logs the message instead of sending it. */
export class LogEmailChannel implements EmailChannel {
  private readonly logger = new Logger('EmailChannel');

  async send(message: EmailMessage): Promise<void> {
    this.logger.log(`[email:log] to ${maskEmail(message.to)}: ${message.subject}`);
  }
}

/** Development SMS channel: logs the message instead of sending it. */
export class LogSmsChannel implements SmsChannel {
  private readonly logger = new Logger('SmsChannel');

  async send(message: SmsMessage): Promise<void> {
    this.logger.log(`[sms:log] to ${maskPhone(message.to)}: ${message.text}`);
  }
}

/** Sends email through the Resend HTTP API. */
export class ResendEmailChannel implements EmailChannel {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async send(message: EmailMessage): Promise<void> {
    const response = await this.fetchImpl('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        html: message.html,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
      }),
    });
    if (!response.ok) {
      throw new Error(`Resend rejected the email (${response.status}): ${await response.text()}`);
    }
  }
}

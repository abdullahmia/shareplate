import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ERROR_CODES } from '@shareplate/common';
import { contactInquirySchema } from '@shareplate/validations';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import type { DatabaseService } from '../src/database/database.service';
import type { EmailChannel, EmailMessage } from '../src/modules/notifications/channels/notification-channels';
import { ContactController } from '../src/modules/public/contact.controller';
import { ContactService } from '../src/modules/public/contact.service';

const INQUIRY_ID = '11111111-1111-4111-8111-111111111111';

const validInquiry = {
  name: 'Rahima Akter',
  email: 'rahima@example.com',
  phone: '+8801711111111',
  subject: 'Partnering as a community kitchen',
  message: 'We run a kitchen in Mirpur and would like to collect surplus food every evening.',
};

function createDb() {
  const query = vi.fn(async (_sql: string, _params: unknown[] = []) => ({
    rows: [{ id: INQUIRY_ID, created_at: new Date('2026-11-21T08:00:00Z') }],
  }));
  return { db: { query } as unknown as DatabaseService, query };
}

function createEmail(send: EmailChannel['send'] = async () => undefined) {
  const sent: EmailMessage[] = [];
  const channel: EmailChannel = {
    send: vi.fn(async (message: EmailMessage) => {
      sent.push(message);
      return send(message);
    }),
  };
  return { channel, sent };
}

/**
 * The real controller behind the global prefix, ThrottlerGuard and exception filter, as in
 * `main.ts` and `app.module.ts`, with a fake database and email channel.
 */
async function buildApp(db: DatabaseService, email: EmailChannel) {
  const moduleRef = await Test.createTestingModule({
    imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 100 }])],
    controllers: [ContactController],
    providers: [
      { provide: ContactService, useValue: new ContactService(db, email) },
      { provide: APP_FILTER, useClass: GlobalExceptionFilter },
      { provide: APP_GUARD, useClass: ThrottlerGuard },
    ],
  }).compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(new FastifyAdapter());
  app.setGlobalPrefix('api/v1');
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

const post = (app: NestFastifyApplication, payload: unknown) =>
  app.inject({ method: 'POST', url: '/api/v1/public/contact', payload: payload as Record<string, unknown> });

describe('POST /api/v1/public/contact (FR-58, NFR-11)', () => {
  let app: NestFastifyApplication | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('saves a valid inquiry with 201 Created and forwards it to support', async () => {
    const { db, query } = createDb();
    const { channel, sent } = createEmail();
    app = await buildApp(db, channel);

    const response = await post(app, validInquiry);

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ id: INQUIRY_ID, createdAt: '2026-11-21T08:00:00.000Z' });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]![0]).toContain('INSERT INTO public.contact_inquiries');
    expect(query.mock.calls[0]![1]).toEqual([
      validInquiry.name,
      validInquiry.email,
      validInquiry.phone,
      validInquiry.subject,
      validInquiry.message,
    ]);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      to: 'support@shareplate.local',
      replyTo: validInquiry.email,
      subject: `[Shareplat contact] ${validInquiry.subject}`,
    });
    expect(sent[0]!.text).toContain(validInquiry.message);
  });

  it('stores a blank phone as NULL', async () => {
    const { db, query } = createDb();
    app = await buildApp(db, createEmail().channel);

    const response = await post(app, { ...validInquiry, phone: '  ' });

    expect(response.statusCode).toBe(201);
    expect(query.mock.calls[0]![1]![2]).toBeNull();
  });

  it('rejects an invalid email with 400 Bad Request and saves nothing', async () => {
    const { db, query } = createDb();
    app = await buildApp(db, createEmail().channel);

    const response = await post(app, { ...validInquiry, email: 'not-an-email' });

    expect(response.statusCode).toBe(400);
    expect(response.json()).toMatchObject({
      errorCode: ERROR_CODES.VALIDATION_ERROR,
      details: { email: ['Invalid email address'] },
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('rejects messages outside the length limits', async () => {
    const { db } = createDb();
    app = await buildApp(db, createEmail().channel);

    const tooShort = await post(app, { ...validInquiry, message: 'Hi' });
    const tooLong = await post(app, { ...validInquiry, message: 'a'.repeat(2001) });

    expect(tooShort.statusCode).toBe(400);
    expect(tooLong.statusCode).toBe(400);
  });

  it('rate-limits the same IP with 429 Too Many Requests after 3 submissions', async () => {
    const { db, query } = createDb();
    app = await buildApp(db, createEmail().channel);

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 4; attempt += 1) {
      statuses.push((await post(app, validInquiry)).statusCode);
    }

    expect(statuses).toEqual([201, 201, 201, 429]);
    expect(query).toHaveBeenCalledTimes(3);
    const limited = await post(app, validInquiry);
    expect(limited.json()).toMatchObject({ errorCode: ERROR_CODES.RATE_LIMIT_EXCEEDED });
  });

  it('still answers 201 when the support email fails, since the inquiry is saved', async () => {
    const { db } = createDb();
    const { channel } = createEmail(async () => {
      throw new Error('Resend is down');
    });
    app = await buildApp(db, channel);

    const response = await post(app, validInquiry);

    expect(response.statusCode).toBe(201);
    expect(channel.send).toHaveBeenCalledTimes(1);
  });
});

describe('ContactService support email', () => {
  it('escapes HTML and keeps the subject on one line', async () => {
    const { db } = createDb();
    const { channel, sent } = createEmail();
    const service = new ContactService(db, channel);

    await service.createInquiry(
      contactInquirySchema.parse({
        ...validInquiry,
        name: '<img src=x onerror=alert(1)>',
        subject: 'Hello\r\nBcc: someone@evil.example',
        message: '<script>alert("x")</script> please call back',
      }),
    );

    expect(sent[0]!.html).not.toContain('<script>');
    expect(sent[0]!.html).not.toContain('<img');
    expect(sent[0]!.html).toContain('&#60;script&#62;');
    expect(sent[0]!.subject).toBe('[Shareplat contact] Hello Bcc: someone@evil.example');
  });
});

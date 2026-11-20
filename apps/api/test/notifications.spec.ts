import { ForbiddenException, type HttpException } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../src/database/database.service';
import { MessagesService } from '../src/modules/messages/messages.service';
import {
  type EmailChannel,
  maskEmail,
  maskPhone,
  ResendEmailChannel,
  type SmsChannel,
} from '../src/modules/notifications/channels/notification-channels';
import { NotificationDeliveryService } from '../src/modules/notifications/notification-delivery.service';
import { NotificationsService } from '../src/modules/notifications/notifications.service';

const CLAIM_ID = '66666666-6666-4666-8666-666666666666';
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000).toISOString();

const donor: AuthenticatedUser = { id: 'donor-1', name: 'Kacchi Bhai', role: 'donor', status: 'active', language: 'en' };
const recipient: AuthenticatedUser = { id: 'recipient-1', name: 'Asha', role: 'recipient', status: 'active', language: 'en' };
const stranger: AuthenticatedUser = { ...recipient, id: 'recipient-2' };

function errorCode(error: unknown) {
  return ((error as HttpException).getResponse() as { errorCode: string }).errorCode;
}

/** A fake database whose answers are chosen per statement; records every call. */
function fakeDb(answer: (sql: string, params: unknown[]) => { rows: unknown[]; rowCount?: number } | undefined) {
  const handler = vi.fn(async (sql: string, params: unknown[] = []) => answer(sql, params) ?? { rows: [], rowCount: 1 });
  const db = {
    query: handler,
    withTransaction: vi.fn(async (fn: (client: unknown) => unknown) => fn({ query: handler })),
  } as unknown as DatabaseService;
  const statements = () => handler.mock.calls.map((c) => ({ sql: String(c[0]), params: c[1] as unknown[] }));
  return { db, statements };
}

function pending(overrides: Record<string, unknown> = {}) {
  return {
    id: 'n-1',
    event_type: 'claim_accepted',
    title_en: 'Claim accepted',
    title_bn: 'দাবি গৃহীত',
    body_en: 'Your claim was accepted.',
    body_bn: 'আপনার দাবি গৃহীত হয়েছে।',
    reference_type: 'claim',
    reference_id: CLAIM_ID,
    email: 'asha@example.com',
    phone: '+8801711111111',
    language: 'en',
    user_status: 'active',
    pref_email: null,
    pref_sms: null,
    ...overrides,
  };
}

function delivery(rows: Record<string, unknown>[], channels: { emailFails?: boolean } = {}) {
  const { db, statements } = fakeDb((sql) => (sql.includes('WITH due AS') ? { rows } : undefined));
  const email: EmailChannel = {
    send: vi.fn(async () => {
      if (channels.emailFails) throw new Error('provider down');
    }),
  };
  const sms: SmsChannel = { send: vi.fn(async () => undefined) };
  const service = new NotificationDeliveryService(db, email, sms);
  const dispatched = () => {
    const update = statements().find((s) => s.sql.includes('SET channels_dispatched'))!;
    return { ids: update.params[0], channels: update.params[1] };
  };
  return { service, email, sms, statements, dispatched };
}

describe('Spec 07: Notifications & Messaging Tests', () => {
  describe('Email & SMS dispatch (FR-37, FR-38, FR-39, FR-42)', () => {
    it('emails and texts an accepted claim by default, with a link to the claim', async () => {
      const { service, email, sms, dispatched } = delivery([pending()]);
      expect(await service.deliverPending()).toBe(1);

      expect(email.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'asha@example.com',
          subject: 'Claim accepted',
          text: expect.stringContaining(`/claims/${CLAIM_ID}`),
        }),
      );
      expect(sms.send).toHaveBeenCalledWith({ to: '+8801711111111', text: 'Shareplate: Your claim was accepted.' });
      expect(dispatched()).toEqual({ ids: ['n-1'], channels: ['in_app,email,sms'] });
    });

    it('follows saved preferences and the user’s language', async () => {
      const { service, email, sms, dispatched } = delivery([
        pending({ pref_email: true, pref_sms: false, language: 'bn' }),
      ]);
      await service.deliverPending();
      expect(email.send).toHaveBeenCalledWith(expect.objectContaining({ subject: 'দাবি গৃহীত' }));
      expect(sms.send).not.toHaveBeenCalled();
      expect(dispatched().channels).toEqual(['in_app,email']);
    });

    it('never texts events outside the time-critical list, even if asked to', async () => {
      const { service, email, sms } = delivery([
        pending({ event_type: 'claim_declined', pref_sms: true, pref_email: false }),
      ]);
      await service.deliverPending();
      expect(sms.send).not.toHaveBeenCalled();
      expect(email.send).not.toHaveBeenCalled();
    });

    it('keeps non-key events in-app only by default', async () => {
      const { service, email } = delivery([pending({ event_type: 'listing_expired' })]);
      await service.deliverPending();
      expect(email.send).not.toHaveBeenCalled();
    });

    it('sends nothing outside the app to inactive users', async () => {
      const { service, email, sms, dispatched } = delivery([pending({ user_status: 'suspended' })]);
      await service.deliverPending();
      expect(email.send).not.toHaveBeenCalled();
      expect(sms.send).not.toHaveBeenCalled();
      expect(dispatched().channels).toEqual(['in_app']);
    });

    it('records only the channels that succeeded', async () => {
      const { service, dispatched } = delivery([pending()], { emailFails: true });
      await service.deliverPending();
      expect(dispatched().channels).toEqual(['in_app,sms']);
    });

    it('claims pending rows atomically and skips old ones', async () => {
      const { service, statements } = delivery([]);
      expect(await service.deliverPending()).toBe(0);
      const claim = statements()[0]!;
      expect(claim.sql).toContain('FOR UPDATE SKIP LOCKED');
      expect(claim.sql).toContain('SET delivery_attempted_at = NOW()');
      expect(claim.params).toEqual([50, '1 day']);
    });

    it('sends through Resend and fails loudly when it is rejected', async () => {
      const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
      await new ResendEmailChannel('re_key', 'Shareplate <hi@shareplate.app>', fetchMock as unknown as typeof fetch).send({
        to: 'asha@example.com',
        subject: 'Hi',
        text: 'Hello',
        html: '<p>Hello</p>',
      });
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe('https://api.resend.com/emails');
      expect(init.headers).toMatchObject({ Authorization: 'Bearer re_key' });
      expect(JSON.parse(init.body as string)).toMatchObject({ to: ['asha@example.com'], subject: 'Hi' });

      const rejecting = vi.fn(async () => new Response('bad', { status: 422 }));
      await expect(
        new ResendEmailChannel('k', 'f', rejecting as unknown as typeof fetch).send({ to: 'a@b.c', subject: 's', text: 't', html: 'h' }),
      ).rejects.toThrow('Resend rejected the email (422)');
    });

    it('masks addresses in logs', () => {
      expect(maskEmail('asha@example.com')).toBe('a***@example.com');
      expect(maskPhone('+8801711111111')).toBe('+880******1111');
    });
  });

  describe('Channel preferences (FR-42)', () => {
    it('merges saved choices with defaults for every event', async () => {
      const { db } = fakeDb((sql) =>
        sql.includes('FROM public.notification_preferences')
          ? { rows: [{ event_type: 'claim_received', email: false, sms: false, web_push: false }] }
          : undefined,
      );
      const prefs = await new NotificationsService(db).getPreferences(donor);
      const byEvent = Object.fromEntries(prefs.map((p) => [p.eventType, p]));
      expect(prefs).toHaveLength(12);
      expect(byEvent.claim_received).toMatchObject({ inApp: true, email: false, smsAvailable: false });
      expect(byEvent.claim_accepted).toMatchObject({ email: true, sms: true, smsAvailable: true });
      expect(byEvent.listing_expired).toMatchObject({ email: false, sms: false });
    });

    it('never stores SMS for events that cannot be texted, and keeps in-app on', async () => {
      const { db, statements } = fakeDb(() => undefined);
      await new NotificationsService(db).updatePreferences(donor, {
        preferences: [
          { eventType: 'claim_declined', inApp: false, email: true, sms: true, webPush: false },
          { eventType: 'pickup_reminder_1h', inApp: true, email: false, sms: true, webPush: false },
        ],
      });
      const upsert = statements().find((s) => s.sql.includes('INSERT INTO public.notification_preferences'))!;
      expect(upsert.sql).toContain('TRUE, p.email');
      expect(upsert.params[3]).toEqual([false, true]);
    });
  });

  describe('1-hour pickup reminder (FR-40)', () => {
    it('reminds both parties once per claim, however often it runs', async () => {
      const { db, statements } = fakeDb(() => ({ rows: [], rowCount: 2 }));
      expect(await new NotificationsService(db).sendPickupReminders()).toBe(2);
      const insert = statements()[0]!;
      expect(insert.params).toEqual([60]);
      expect(insert.sql).toContain("VALUES (c.recipient_id, 'recipient'), (l.donor_id, 'donor')");
      expect(insert.sql).toContain("ON CONFLICT (user_id, reference_id) WHERE event_type = 'pickup_reminder_1h' DO NOTHING");
      expect(insert.sql).toContain("c.status = 'accepted'");
    });
  });

  describe('Chat window rules (FR-41)', () => {
    function chat(claim: Record<string, unknown>, unreadNotification = false) {
      const { db, statements } = fakeDb((sql) => {
        if (sql.includes('FROM public.claims c')) {
          return {
            rows: [
              {
                id: CLAIM_ID,
                status: 'accepted',
                recipient_id: recipient.id,
                donor_id: donor.id,
                closed_at: null,
                listing_title: 'Biryani',
                organization_name: 'Asha Shelter',
                donor_name: 'Kacchi Bhai',
                ...claim,
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO public.messages')) {
          return { rows: [{ id: 'm-1', sender_id: recipient.id, text: 'Our driver Rahim is on the way', is_read: false, sent_at: hoursAgo(0) }] };
        }
        if (sql.includes("event_type = 'new_message' AND NOT is_read") && sql.includes('LIMIT 1')) {
          return { rows: unreadNotification ? [{ '?column?': 1 }] : [] };
        }
        return undefined;
      });
      return { service: new MessagesService(db), statements };
    }
    const text = { text: 'Our driver Rahim is on the way' };

    it('refuses messages before the claim is accepted with 403', async () => {
      const { service } = chat({ status: 'claimed' });
      const error = await service.sendMessage(recipient, CLAIM_ID, text).catch((e) => e);
      expect(error).toBeInstanceOf(ForbiddenException);
      expect(errorCode(error)).toBe('FORBIDDEN');
    });

    it('sends while accepted and notifies the other party', async () => {
      const { service, statements } = chat({});
      const message = await service.sendMessage(recipient, CLAIM_ID, text);
      expect(message).toMatchObject({ id: 'm-1', mine: true });
      const notify = statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual([donor.id]);
      expect(notify.params[1]).toEqual(['new_message']);
      expect((notify.params[4] as string[])[0]).toBe('Asha Shelter: Our driver Rahim is on the way');
    });

    it('does not pile up message notifications the other party has not read', async () => {
      const { service, statements } = chat({}, true);
      await service.sendMessage(donor, CLAIM_ID, text);
      expect(statements().some((s) => s.sql.includes('INSERT INTO public.notifications'))).toBe(false);
    });

    it('still allows messages 12 hours after closure', async () => {
      const { service } = chat({ status: 'closed', closed_at: hoursAgo(12) });
      await expect(service.sendMessage(donor, CLAIM_ID, text)).resolves.toMatchObject({ id: 'm-1' });
    });

    it('closes the chat 24 hours after closure with CHAT_WINDOW_EXPIRED', async () => {
      const { service } = chat({ status: 'closed', closed_at: hoursAgo(25) });
      const error = await service.sendMessage(donor, CLAIM_ID, text).catch((e) => e);
      expect(error).toBeInstanceOf(ForbiddenException);
      expect(errorCode(error)).toBe('CHAT_WINDOW_EXPIRED');
      const history = await service.listMessages(donor, CLAIM_ID);
      expect(history.chat).toMatchObject({ canSend: false, reason: 'window_expired' });
    });

    it('keeps strangers out, but lets admins read', async () => {
      const { service } = chat({});
      await expect(service.sendMessage(stranger, CLAIM_ID, text)).rejects.toThrow(ForbiddenException);
      await expect(service.listMessages(stranger, CLAIM_ID)).rejects.toThrow(ForbiddenException);
      await expect(
        service.listMessages({ ...donor, id: 'admin-1', role: 'admin' }, CLAIM_ID),
      ).resolves.toMatchObject({ chat: { canSend: true } });
    });
  });

  describe('90-day message retention (Sec 6.3)', () => {
    it('deletes messages of claims that ended more than 90 days ago', async () => {
      const { db, statements } = fakeDb(() => ({ rows: [], rowCount: 3 }));
      expect(await new MessagesService(db).purgeExpiredMessages()).toBe(3);
      const purge = statements()[0]!;
      expect(purge.sql).toContain('COALESCE(c.closed_at, c.cancelled_at) < NOW() - make_interval(days => $1)');
      expect(purge.params).toEqual([90]);
    });
  });
});

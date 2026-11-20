import { Injectable, NotFoundException } from '@nestjs/common';
import {
  type AuthenticatedUser,
  defaultNotificationChannels,
  ERROR_CODES,
  NOTIFICATION_EVENT_TYPES,
  type NotificationEventType,
  PICKUP_REMINDER_LEAD_MINUTES,
  SMS_ELIGIBLE_EVENTS,
} from '@shareplate/common';
import type {
  ListNotificationsQuery,
  UpdateNotificationPreferencesInput,
} from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

interface NotificationRow {
  id: string;
  event_type: NotificationEventType;
  title_en: string;
  title_bn: string;
  body_en: string;
  body_bn: string;
  reference_type: string | null;
  reference_id: string | null;
  channels_dispatched: string[];
  is_read: boolean;
  read_at: string | Date | null;
  sent_at: string | Date;
  total_count: number;
}

interface PreferenceRow {
  event_type: NotificationEventType;
  email: boolean;
  sms: boolean;
  web_push: boolean;
}

/** In-app notifications (FR-37), channel preferences (FR-42) and pickup reminders (FR-40). */
@Injectable()
export class NotificationsService {
  constructor(private readonly databaseService: DatabaseService) {}

  /** The user's notifications, newest first, with their unread total (FR-37). */
  async listMyNotifications(user: AuthenticatedUser, query: ListNotificationsQuery) {
    const [rows, unread] = await Promise.all([
      this.databaseService.query<NotificationRow>(
        `SELECT id, event_type, title_en, title_bn, body_en, body_bn, reference_type,
           reference_id, channels_dispatched, is_read, read_at, sent_at,
           COUNT(*) OVER()::int AS total_count
         FROM public.notifications
         WHERE user_id = $1 AND (NOT $2::boolean OR NOT is_read)
         ORDER BY sent_at DESC, id DESC
         LIMIT $3 OFFSET $4`,
        [user.id, query.unreadOnly, query.limit, (query.page - 1) * query.limit],
      ),
      this.databaseService.query<{ total: number }>(
        `SELECT COUNT(*)::int AS total FROM public.notifications
         WHERE user_id = $1 AND NOT is_read`,
        [user.id],
      ),
    ]);

    const totalItems = rows.rows[0]?.total_count ?? 0;
    return {
      items: rows.rows.map((row) => ({
        id: row.id,
        eventType: row.event_type,
        titleEn: row.title_en,
        titleBn: row.title_bn,
        bodyEn: row.body_en,
        bodyBn: row.body_bn,
        referenceType: row.reference_type,
        referenceId: row.reference_id,
        channels: row.channels_dispatched,
        isRead: row.is_read,
        readAt: row.read_at,
        sentAt: row.sent_at,
      })),
      unreadCount: unread.rows[0]?.total ?? 0,
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }

  async markRead(user: AuthenticatedUser, notificationId: string) {
    const result = await this.databaseService.query(
      `UPDATE public.notifications
       SET is_read = TRUE, read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND user_id = $2`,
      [notificationId, user.id],
    );
    if (result.rowCount === 0) {
      throw new NotFoundException({
        errorCode: ERROR_CODES.NOT_FOUND,
        message: 'Notification not found',
      });
    }
    return { read: true };
  }

  async markAllRead(user: AuthenticatedUser) {
    const result = await this.databaseService.query(
      `UPDATE public.notifications SET is_read = TRUE, read_at = NOW()
       WHERE user_id = $1 AND NOT is_read`,
      [user.id],
    );
    return { updated: result.rowCount ?? 0 };
  }

  /**
   * The full channel matrix for every event (FR-42): saved choices, or the defaults for events
   * the user never changed. In-app is always on (FR-37); SMS only exists for time-critical
   * events (FR-39). Web push is stored for a later release.
   */
  async getPreferences(user: AuthenticatedUser) {
    const result = await this.databaseService.query<PreferenceRow>(
      `SELECT event_type, email, sms, web_push
       FROM public.notification_preferences
       WHERE user_id = $1`,
      [user.id],
    );
    const saved = new Map(result.rows.map((row) => [row.event_type, row]));

    return NOTIFICATION_EVENT_TYPES.map((eventType) => {
      const row = saved.get(eventType);
      const defaults = defaultNotificationChannels(eventType);
      const smsAvailable = SMS_ELIGIBLE_EVENTS.includes(eventType);
      return {
        eventType,
        inApp: true,
        email: row?.email ?? defaults.email,
        sms: smsAvailable && (row?.sms ?? defaults.sms),
        webPush: row?.web_push ?? false,
        smsAvailable,
      };
    });
  }

  async updatePreferences(user: AuthenticatedUser, input: UpdateNotificationPreferencesInput) {
    const items = input.preferences;
    await this.databaseService.query(
      `INSERT INTO public.notification_preferences (
         user_id, event_type, in_app, email, sms, web_push, updated_at
       )
       SELECT $1, p.event_type, TRUE, p.email, p.sms, p.web_push, NOW()
       FROM unnest($2::text[], $3::boolean[], $4::boolean[], $5::boolean[])
         AS p(event_type, email, sms, web_push)
       ON CONFLICT (user_id, event_type) DO UPDATE SET
         in_app = TRUE,
         email = EXCLUDED.email,
         sms = EXCLUDED.sms,
         web_push = EXCLUDED.web_push,
         updated_at = NOW()`,
      [
        user.id,
        items.map((item) => item.eventType),
        items.map((item) => item.email),
        items.map((item) => item.sms && SMS_ELIGIBLE_EVENTS.includes(item.eventType)),
        items.map((item) => item.webPush),
      ],
    );
    return this.getPreferences(user);
  }

  /**
   * Reminds the Donor and the Recipient of every accepted claim whose pickup window opens
   * within the next hour (FR-40). A unique index makes each reminder one-off however often
   * this runs, so a claim accepted less than an hour ahead is reminded straight away.
   * Returns the number of reminders created.
   */
  async sendPickupReminders(): Promise<number> {
    const result = await this.databaseService.query(
      `INSERT INTO public.notifications (
         user_id, event_type, title_en, title_bn, body_en, body_bn, reference_type, reference_id
       )
       SELECT r.user_id, 'pickup_reminder_1h',
         'Pickup opens soon', 'পিকআপ শীঘ্রই শুরু',
         CASE r.side
           WHEN 'recipient' THEN 'Pickup for "' || l.title || '" opens at ' || t.at || '. Have your handover code ready.'
           ELSE o.name || ' will collect ' || trim_scale(c.quantity) || ' ' || mu.name_en || ' of "' || l.title || '" from ' || t.at || '.'
         END,
         CASE r.side
           WHEN 'recipient' THEN '"' || l.title || '" এর পিকআপ ' || t.at || ' এ শুরু। হস্তান্তর কোড প্রস্তুত রাখুন।'
           ELSE o.name || ' ' || t.at || ' থেকে "' || l.title || '" এর ' || trim_scale(c.quantity) || ' ' || mu.name_bn || ' সংগ্রহ করবে।'
         END,
         'claim', c.id
       FROM public.claims c
       JOIN public.listings l ON l.id = c.listing_id
       JOIN public.organizations o ON o.id = c.organization_id
       JOIN public.measurement_units mu ON mu.id = l.unit_id
       CROSS JOIN LATERAL (
         SELECT to_char(l.pickup_window_start AT TIME ZONE 'Asia/Dhaka', 'FMHH12:MI AM') AS at
       ) t
       CROSS JOIN LATERAL (
         VALUES (c.recipient_id, 'recipient'), (l.donor_id, 'donor')
       ) AS r(user_id, side)
       WHERE c.status = 'accepted'
         AND l.pickup_window_start > NOW()
         AND l.pickup_window_start <= NOW() + make_interval(mins => $1)
       ON CONFLICT (user_id, reference_id) WHERE event_type = 'pickup_reminder_1h' DO NOTHING`,
      [PICKUP_REMINDER_LEAD_MINUTES],
    );
    return result.rowCount ?? 0;
  }
}

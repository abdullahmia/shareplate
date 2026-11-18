import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { sqlValueList } from './sql.utils';
import { users } from './users.schema';

// In-app notifications from migration 0003 (FR-37)

export const NOTIFICATION_EVENT_TYPES = [
  'verification_decision',
  'claim_received',
  'claim_accepted',
  'claim_declined',
  'claim_cancelled',
  'listing_expired',
  'pickup_reminder_1h',
  'handover_completed',
  'new_message',
  'search_alert_match',
  'moderation_warning',
] as const;
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];

export const NOTIFICATION_REFERENCE_TYPES = ['listing', 'claim', 'organization', 'report'] as const;
export type NotificationReferenceType = (typeof NOTIFICATION_REFERENCE_TYPES)[number];

export const NOTIFICATION_CHANNELS = ['in_app', 'email', 'sms', 'web_push'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull(),
    eventType: text('event_type', { enum: NOTIFICATION_EVENT_TYPES }).notNull(),
    titleEn: text('title_en').notNull(),
    titleBn: text('title_bn').notNull(),
    bodyEn: text('body_en').notNull(),
    bodyBn: text('body_bn').notNull(),
    referenceType: text('reference_type', { enum: NOTIFICATION_REFERENCE_TYPES }),
    referenceId: uuid('reference_id'),
    channelsDispatched: text('channels_dispatched')
      .$type<NotificationChannel>()
      .array()
      .notNull()
      .default(sql`'{in_app}'`),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'notifications_user_id_fkey',
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    check(
      'notifications_event_type_check',
      sql`${table.eventType} IN (${sqlValueList(NOTIFICATION_EVENT_TYPES)})`,
    ),
    check(
      'notifications_reference_type_check',
      sql`${table.referenceType} IN (${sqlValueList(NOTIFICATION_REFERENCE_TYPES)})`,
    ),
    index('idx_notifications_user_unread').on(
      table.userId,
      table.isRead,
      table.sentAt.desc().nullsFirst(),
    ),
  ],
).enableRLS();

export type Notification = typeof notifications.$inferSelect;
export type NewNotification = typeof notifications.$inferInsert;

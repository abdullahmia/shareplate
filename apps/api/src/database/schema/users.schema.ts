import { DONOR_TYPES, SUPPORTED_LOCALES } from '@shareplate/common';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  pgView,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { authUsers } from 'drizzle-orm/supabase';
import { userRoleEnum, userStatusEnum } from './enums.schema';
import { geographyPoint } from './geography.type';
import { areas } from './reference-data.schema';
import { sqlValueList } from './sql.utils';

// Users, private details and notification preferences from migration 0002 (FR-01 to FR-08)

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').unique('users_email_key'),
    phone: text('phone').unique('users_phone_key'),
    role: userRoleEnum('role').notNull().default('donor'),
    donorType: text('donor_type', { enum: DONOR_TYPES }),
    status: userStatusEnum('status').notNull().default('pending_verification'),
    language: text('language', { enum: SUPPORTED_LOCALES }).notNull().default('en'),
    avatarUrl: text('avatar_url'),
    termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }).notNull().defaultNow(),
    privacyAcceptedAt: timestamp('privacy_accepted_at', { withTimezone: true })
      .notNull()
      .defaultNow(),
    failedLoginAttempts: integer('failed_login_attempts').notNull().default(0),
    lockedUntil: timestamp('locked_until', { withTimezone: true }),
    deletionRequestedAt: timestamp('deletion_requested_at', { withTimezone: true }),
    anonymizedAt: timestamp('anonymized_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (table) => [
    foreignKey({
      name: 'users_id_fkey',
      columns: [table.id],
      foreignColumns: [authUsers.id],
    }).onDelete('cascade'),
    check('users_name_check', sql`char_length(trim(${table.name})) BETWEEN 2 AND 120`),
    check(
      'users_donor_type_check',
      sql`${table.donorType} IS NULL OR ${table.donorType} IN (${sqlValueList(DONOR_TYPES)})`,
    ),
    check('users_language_check', sql`${table.language} IN (${sqlValueList(SUPPORTED_LOCALES)})`),
    check('users_failed_login_attempts_check', sql`${table.failedLoginAttempts} >= 0`),
    check(
      'email_or_phone_required',
      sql`${table.anonymizedAt} IS NOT NULL OR ${table.email} IS NOT NULL OR ${table.phone} IS NOT NULL`,
    ),
    index('idx_users_role_status').on(table.role, table.status),
    // Daily anonymization job (NFR-14)
    index('idx_users_deletion_requested')
      .on(table.deletionRequestedAt)
      .where(sql`${table.deletionRequestedAt} IS NOT NULL AND ${table.anonymizedAt} IS NULL`),
  ],
).enableRLS();

export const userPrivateDetails = pgTable(
  'user_private_details',
  {
    userId: uuid('user_id').primaryKey(),
    addressLine: text('address_line'),
    areaId: uuid('area_id'),
    location: geographyPoint('location'),
    secondaryPhone: text('secondary_phone'),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (table) => [
    foreignKey({
      name: 'user_private_details_user_id_fkey',
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'user_private_details_area_id_fkey',
      columns: [table.areaId],
      foreignColumns: [areas.id],
    }).onDelete('set null'),
    index('idx_user_private_details_area').on(table.areaId),
  ],
).enableRLS();

export const notificationPreferences = pgTable(
  'notification_preferences',
  {
    userId: uuid('user_id').notNull(),
    eventType: text('event_type').notNull(),
    inApp: boolean('in_app').notNull().default(true),
    email: boolean('email').notNull().default(true),
    sms: boolean('sms').notNull().default(false),
    webPush: boolean('web_push').notNull().default(false),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (table) => [
    primaryKey({ name: 'notification_preferences_pkey', columns: [table.userId, table.eventType] }),
    foreignKey({
      name: 'notification_preferences_user_id_fkey',
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
  ],
).enableRLS();

/** Non-sensitive fields of active users (managed by migration 0002). */
export const publicProfiles = pgView('public_profiles', {
  id: uuid('id'),
  name: text('name'),
  role: userRoleEnum('role'),
  donorType: text('donor_type', { enum: DONOR_TYPES }),
  avatarUrl: text('avatar_url'),
  createdAt: timestamp('created_at', { withTimezone: true }),
}).existing();

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type UserPrivateDetails = typeof userPrivateDetails.$inferSelect;
export type NewUserPrivateDetails = typeof userPrivateDetails.$inferInsert;
export type NotificationPreference = typeof notificationPreferences.$inferSelect;
export type NewNotificationPreference = typeof notificationPreferences.$inferInsert;

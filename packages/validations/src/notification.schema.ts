import { MAX_MESSAGE_LENGTH, NOTIFICATION_EVENT_TYPES } from '@shareplate/common';
import { z } from 'zod';

/** `POST /claims/:id/messages` (FR-41). */
export const sendClaimMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(MAX_MESSAGE_LENGTH, `Keep messages under ${MAX_MESSAGE_LENGTH} characters`),
});

export type SendClaimMessageInput = z.infer<typeof sendClaimMessageSchema>;

/** `GET /notifications`: newest first, optionally unread only (FR-37). */
export const listNotificationsQuerySchema = z.object({
  unreadOnly: z
    .preprocess((value) => value === true || value === 'true', z.boolean())
    .default(false),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

/**
 * One row of the channel matrix (FR-42). In-app delivery cannot be turned off (FR-37), so
 * `inApp` is accepted for compatibility but always stored as true.
 */
export const updateNotificationPreferenceItemSchema = z.object({
  eventType: z.enum(NOTIFICATION_EVENT_TYPES),
  inApp: z.boolean().default(true),
  email: z.boolean(),
  sms: z.boolean(),
  webPush: z.boolean().default(false),
});

export const updateNotificationPreferencesSchema = z.object({
  preferences: z
    .array(updateNotificationPreferenceItemSchema)
    .min(1)
    .max(NOTIFICATION_EVENT_TYPES.length)
    .refine(
      (items) => new Set(items.map((item) => item.eventType)).size === items.length,
      'Each event type may appear once',
    ),
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;

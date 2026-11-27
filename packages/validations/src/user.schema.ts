import { DONOR_TYPES, SUPPORTED_LOCALES } from '@shareplate/common';
import { z } from 'zod';

/** A blank optional field means "not provided", not an empty (invalid) value. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export const notificationChannelPreferenceSchema = z.object({
  eventType: z.string().min(1),
  inApp: z.boolean(),
  email: z.boolean(),
  sms: z.boolean(),
  webPush: z.boolean().default(false),
});

export type NotificationChannelPreferenceInput = z.infer<
  typeof notificationChannelPreferenceSchema
>;

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.preprocess(blankToUndefined, z.string().trim().min(7).max(20).optional()),
  secondaryPhone: z.preprocess(blankToUndefined, z.string().trim().min(7).max(20).optional()),
  donorType: z.enum(DONOR_TYPES).optional(),
  language: z.enum(SUPPORTED_LOCALES).optional(),
  avatarUrl: z.string().url().optional().nullable(),
  addressLine: z.string().trim().max(300).optional(),
  areaId: z.string().uuid().optional().nullable(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  notificationPreferences: z.array(notificationChannelPreferenceSchema).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const deactivateAccountSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  requestPersonalDataDeletion: z.boolean().default(false),
});

export type DeactivateAccountInput = z.infer<typeof deactivateAccountSchema>;

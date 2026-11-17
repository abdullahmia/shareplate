import { z } from 'zod';

export const sendClaimMessageSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty').max(2000),
});

export type SendClaimMessageInput = z.infer<typeof sendClaimMessageSchema>;

export const updateNotificationPreferenceItemSchema = z.object({
  eventType: z.string().min(1),
  inApp: z.boolean(),
  email: z.boolean(),
  sms: z.boolean(),
  webPush: z.boolean(),
});

export const updateNotificationPreferencesSchema = z.object({
  preferences: z.array(updateNotificationPreferenceItemSchema),
});

export type UpdateNotificationPreferencesInput = z.infer<
  typeof updateNotificationPreferencesSchema
>;

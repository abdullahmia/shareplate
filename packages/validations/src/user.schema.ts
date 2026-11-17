import { DONOR_TYPES, SUPPORTED_LOCALES } from '@shareplate/common';
import { z } from 'zod';

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(7).max(20).optional(),
  donorType: z.enum(DONOR_TYPES).optional(),
  language: z.enum(SUPPORTED_LOCALES).optional(),
  avatarUrl: z.string().url().optional().nullable(),
  addressLine: z.string().trim().max(300).optional(),
  areaId: z.string().uuid().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const deactivateAccountSchema = z.object({
  reason: z.string().trim().max(500).optional(),
  requestPersonalDataDeletion: z.boolean().default(false),
});

export type DeactivateAccountInput = z.infer<typeof deactivateAccountSchema>;

import { z } from 'zod';

export const createClaimSchema = z.object({
  listingId: z.string().uuid(),
  quantity: z.number().positive('Claim quantity must be greater than 0'),
  collectorName: z.string().trim().min(2, 'Collector name is required').max(120),
  collectorPhone: z.string().trim().min(7, 'Collector phone is required').max(20),
  estimatedArrivalAt: z.string().datetime(),
  noteToDonor: z.string().trim().max(500).optional(),
});

export type CreateClaimInput = z.infer<typeof createClaimSchema>;

export const updatePickupArrangementSchema = z.object({
  collectorName: z.string().trim().min(2).max(120),
  collectorPhone: z.string().trim().min(7).max(20),
  estimatedArrivalAt: z.string().datetime(),
});

export type UpdatePickupArrangementInput = z.infer<typeof updatePickupArrangementSchema>;

export const confirmHandoverSchema = z.object({
  handoverCode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Handover code must be a 6-digit number (FR-34)'),
});

export type ConfirmHandoverInput = z.infer<typeof confirmHandoverSchema>;

export const cancelOrDeclineClaimSchema = z.object({
  reason: z.string().trim().min(2).max(500).optional(),
});

export type CancelOrDeclineClaimInput = z.infer<typeof cancelOrDeclineClaimSchema>;

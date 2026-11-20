import { CLAIM_STATUSES } from '@shareplate/common';
import { z } from 'zod';

const phone = (requiredMessage: string) =>
  z
    .string()
    .trim()
    .min(7, requiredMessage)
    .max(20)
    .regex(/^\+?[0-9\s-]+$/, 'Enter a valid phone number');

/**
 * A verified Recipient's claim for part or all of a listing's remaining quantity (FR-24, FR-29).
 * The quantity and arrival time are checked against the listing inside the claim transaction.
 */
export const createClaimSchema = z.object({
  listingId: z.string().uuid(),
  quantity: z
    .number({ invalid_type_error: 'Enter a quantity' })
    .positive('Claim quantity must be greater than 0')
    .max(99_999_999)
    .refine((value) => Number.isInteger(value * 100), 'Use at most 2 decimal places'),
  collectorName: z.string().trim().min(2, 'Collector name is required').max(120),
  collectorPhone: phone('Collector phone is required'),
  estimatedArrivalAt: z.string().datetime({ offset: true, message: 'Choose a pickup time' }),
  noteToDonor: z.string().trim().max(500).optional(),
});

export type CreateClaimInput = z.infer<typeof createClaimSchema>;

/** `GET /claims/my`: a Recipient's own claims, or the claims on a Donor's listings. */
export const myClaimsQuerySchema = z.object({
  status: z
    .preprocess(
      (value) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value),
      z.array(z.enum(CLAIM_STATUSES)),
    )
    .optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type MyClaimsQuery = z.infer<typeof myClaimsQuerySchema>;

/**
 * `PATCH /claims/:id/pickup-arrangement`: who collects an open claim and when (FR-29). The
 * time is checked against the listing's pickup window by the API.
 */
export const updatePickupArrangementSchema = z.object({
  collectorName: z.string().trim().min(2, 'Collector name is required').max(120),
  collectorPhone: phone('Collector phone is required'),
  estimatedArrivalAt: z.string().datetime({ offset: true, message: 'Choose a pickup time' }),
});

export type UpdatePickupArrangementInput = z.infer<typeof updatePickupArrangementSchema>;

/** `POST /claims/:id/confirm-handover`: the code the collector shows the Donor (FR-34). */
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

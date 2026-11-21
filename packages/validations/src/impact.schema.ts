import { MAX_IMPACT_RECEIPT_DAYS } from '@shareplate/common';
import { z } from 'zod';

const DAY_MS = 86_400_000;

/** A calendar date `YYYY-MM-DD` that exists (no 2026-02-30). */
export const calendarDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
  }, 'Enter a valid date');

const dayNumber = (value: string) => Date.parse(`${value}T00:00:00Z`) / DAY_MS;

/**
 * `GET /impact/me` (FR-49): totals, the monthly chart and handover history, optionally for an
 * inclusive date range in Dhaka time.
 */
export const impactQuerySchema = z
  .object({
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .refine((input) => !input.from || !input.to || input.from <= input.to, {
    path: ['to'],
    message: 'The end date must be on or after the start date',
  });
export type ImpactQuery = z.infer<typeof impactQuerySchema>;

/** `GET /impact/me/receipt.pdf` (FR-51): a donation summary for an inclusive date range. */
export const impactReceiptQuerySchema = z
  .object({
    from: calendarDateSchema,
    to: calendarDateSchema,
  })
  .refine((input) => input.from <= input.to, {
    path: ['to'],
    message: 'The end date must be on or after the start date',
  })
  .refine((input) => dayNumber(input.to) - dayNumber(input.from) < MAX_IMPACT_RECEIPT_DAYS, {
    path: ['to'],
    message: `A summary can cover at most ${MAX_IMPACT_RECEIPT_DAYS} days`,
  });
export type ImpactReceiptQuery = z.infer<typeof impactReceiptQuerySchema>;

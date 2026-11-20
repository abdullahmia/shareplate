import {
  DIETARY_TAGS,
  MAX_LISTING_PHOTOS,
  MY_LISTING_TABS,
  RECURRING_LISTING_DEFAULT_TIMEZONE,
} from '@shareplate/common';
import { z } from 'zod';

const isoDateTime = (label: string) =>
  z.string({ required_error: `${label} is required` }).datetime({
    offset: true,
    message: `${label} must be a valid date and time`,
  });

/**
 * Step 1 of the listing wizard: what the food is (FR-14, FR-16).
 */
export const listingFoodDetailsSchema = z.object({
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  description: z.string().trim().max(1000).optional(),
  categoryId: z.string().uuid('Choose a food category'),
  quantity: z
    .number({ invalid_type_error: 'Enter a quantity' })
    .positive('Quantity must be greater than 0')
    .max(99_999_999, 'Quantity is too large'),
  unitId: z.string().uuid('Choose a unit'),
  dietaryTags: z.array(z.enum(DIETARY_TAGS)).default([]),
  allergenTags: z.array(z.string().uuid()).default([]),
  storageNotes: z.string().trim().min(2, 'Storage notes are required').max(500),
  photos: z
    .array(z.string().url())
    .max(MAX_LISTING_PHOTOS, `Up to ${MAX_LISTING_PHOTOS} photos are allowed`)
    .default([]),
});

export type ListingFoodDetailsInput = z.infer<typeof listingFoodDetailsSchema>;

const listingTimingFields = z.object({
  preparedAt: isoDateTime('Prepared-at time'),
  expiresAt: isoDateTime('Expiry time'),
  pickupWindowStart: isoDateTime('Pickup window start'),
  pickupWindowEnd: isoDateTime('Pickup window end'),
  autoAcceptFirstClaim: z.boolean().default(false),
});

/**
 * Step 3 of the listing wizard: where to collect it (FR-17). The exact address, pin and
 * phone are stored privately and revealed only to a Recipient whose claim was accepted.
 */
export const listingLocationSchema = z.object({
  areaId: z.string().uuid('Choose the area of the pickup location'),
  exactAddress: z.string().trim().min(5, 'Exact pickup address is required').max(300),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  pickupInstructions: z.string().trim().max(500).optional(),
  contactPhone: z
    .string()
    .trim()
    .min(7, 'Enter a contact phone number')
    .max(20)
    .regex(/^\+?[0-9\s-]+$/, 'Enter a valid phone number'),
});

export type ListingLocationInput = z.infer<typeof listingLocationSchema>;

export interface ListingTimes {
  preparedAt?: string | Date;
  expiresAt?: string | Date;
  pickupWindowStart?: string | Date;
  pickupWindowEnd?: string | Date;
}

export interface ListingTimingIssue {
  path: keyof ListingTimes;
  message: string;
}

/**
 * Food-safety timing rules shared by the API and the wizard (FR-15, Sec 6.2). Each rule runs
 * only when both of its values are present, so it also fits partial updates.
 */
export function getListingTimingIssues(
  times: ListingTimes,
  now: Date = new Date(),
): ListingTimingIssue[] {
  const toTime = (value: string | Date | undefined) =>
    value === undefined || value === '' ? null : new Date(value).getTime();
  const preparedAt = toTime(times.preparedAt);
  const expiresAt = toTime(times.expiresAt);
  const start = toTime(times.pickupWindowStart);
  const end = toTime(times.pickupWindowEnd);
  const issues: ListingTimingIssue[] = [];

  if (expiresAt !== null && expiresAt <= now.getTime()) {
    issues.push({ path: 'expiresAt', message: 'Expiry time must be in the future' });
  }
  if (expiresAt !== null && preparedAt !== null && expiresAt <= preparedAt) {
    issues.push({ path: 'expiresAt', message: 'Expiry time must be after prepared-at time' });
  }
  if (start !== null && end !== null && end <= start) {
    issues.push({
      path: 'pickupWindowEnd',
      message: 'Pickup window end must be after pickup window start',
    });
  }
  if (end !== null && expiresAt !== null && end > expiresAt) {
    issues.push({
      path: 'pickupWindowEnd',
      message: 'Pickup window must end on or before food expiry time',
    });
  }
  if (end !== null && end <= now.getTime()) {
    issues.push({ path: 'pickupWindowEnd', message: 'Pickup window end must be in the future' });
  }
  return issues;
}

function refineTiming(value: ListingTimes, ctx: z.RefinementCtx) {
  for (const issue of getListingTimingIssues(value)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: [issue.path], message: issue.message });
  }
}

const safetyConfirmation = z.literal(true, {
  errorMap: () => ({ message: 'You must confirm that the food is safe and fresh (NFR-22)' }),
});

/**
 * Step 2 of the listing wizard: timing and the mandatory safety confirmation (FR-15, NFR-22).
 */
export const listingTimingSchema = listingTimingFields
  .extend({ safetyConfirmed: safetyConfirmation })
  .superRefine(refineTiming);

export type ListingTimingInput = z.infer<typeof listingTimingSchema>;

export const createListingSchema = listingFoodDetailsSchema
  .merge(listingTimingFields)
  .merge(listingLocationSchema)
  .extend({
    safetyConfirmed: safetyConfirmation,
    /** Set when the listing was repeated from a past one (FR-20). */
    templateSourceId: z.string().uuid().optional(),
  })
  .superRefine(refineTiming);

export type CreateListingInput = z.infer<typeof createListingSchema>;

/** Fields whose change alters food safety, so the Donor must confirm safety again (NFR-22). */
const SAFETY_RELEVANT_FIELDS = [
  'preparedAt',
  'expiresAt',
  'storageNotes',
  'dietaryTags',
  'allergenTags',
] as const;

export const updateListingSchema = listingFoodDetailsSchema
  .merge(listingTimingFields)
  .merge(listingLocationSchema)
  .partial()
  .extend({
    description: z.string().trim().max(1000).nullable().optional(),
    pickupInstructions: z.string().trim().max(500).nullable().optional(),
    safetyConfirmed: safetyConfirmation.optional(),
  })
  .superRefine((value, ctx) => {
    const fields = Object.keys(value).filter((key) => key !== 'safetyConfirmed');
    if (fields.length === 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'No changes were provided' });
    }
    if ((value.lat === undefined) !== (value.lng === undefined)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lat'],
        message: 'Latitude and longitude must be updated together',
      });
    }
    const touchesSafety = SAFETY_RELEVANT_FIELDS.some((field) => value[field] !== undefined);
    if (touchesSafety && value.safetyConfirmed !== true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['safetyConfirmed'],
        message: 'Confirm again that the food is safe and fresh (NFR-22)',
      });
    }
    refineTiming(value, ctx);
  });

export type UpdateListingInput = z.infer<typeof updateListingSchema>;

export const cancelListingSchema = z.object({
  reason: z.string().trim().max(500).optional(),
});

export type CancelListingInput = z.infer<typeof cancelListingSchema>;

export const myListingsQuerySchema = z.object({
  tab: z.enum(MY_LISTING_TABS).default('active'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type MyListingsQuery = z.infer<typeof myListingsQuerySchema>;

function isValidTimeZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone });
    return true;
  } catch {
    return false;
  }
}

const recurringDays = z
  .array(z.number().int().min(1).max(7))
  .min(1, 'Choose at least one day')
  .max(7)
  .transform((days) => [...new Set(days)].sort((a, b) => a - b));

const publishTime = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Publish time must be in HH:MM (24-hour) format');

/**
 * Recurring listing schedule (FR-21). Days use ISO numbering: 1 = Monday ... 7 = Sunday.
 * Each generated listing copies the template and keeps its timing offsets from publish time.
 */
export const createRecurringScheduleSchema = z.object({
  templateListingId: z.string().uuid('Choose the listing to repeat'),
  days: recurringDays,
  publishTime,
  timezone: z
    .string()
    .default(RECURRING_LISTING_DEFAULT_TIMEZONE)
    .refine(isValidTimeZone, 'Unknown time zone'),
  safetyConfirmed: safetyConfirmation,
});

export type CreateRecurringScheduleInput = z.infer<typeof createRecurringScheduleSchema>;

export const updateRecurringScheduleSchema = z
  .object({
    days: recurringDays.optional(),
    publishTime: publishTime.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((value) => Object.values(value).some((v) => v !== undefined), {
    message: 'No changes were provided',
  });

export type UpdateRecurringScheduleInput = z.infer<typeof updateRecurringScheduleSchema>;

const stringArrayParam = z.preprocess(
  (value) => (typeof value === 'string' ? value.split(',').filter(Boolean) : value),
  z.array(z.string()).optional(),
);

export const discoverListingsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.5).max(100).default(10),
  categoryId: z.string().uuid().optional(),
  dietaryTags: stringArrayParam,
  /** Hide listings containing any of these allergen tag ids (FR-23). */
  excludeAllergens: stringArrayParam.pipe(z.array(z.string().uuid()).optional()),
  minQuantity: z.coerce.number().positive().optional(),
  /** Only listings whose pickup window opens at or before this time (FR-23). */
  pickupBefore: z.string().datetime({ offset: true }).optional(),
  sortBy: z.enum(['distance', 'expires_at']).default('expires_at'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type DiscoverListingsQuery = z.infer<typeof discoverListingsQuerySchema>;

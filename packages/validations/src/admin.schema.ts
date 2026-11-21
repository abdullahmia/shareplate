import {
  AUDIT_TARGET_TYPES,
  LISTING_STATUSES,
  MAX_ADMIN_ANALYTICS_DAYS,
  REFERENCE_DATA_TYPES,
  USER_ROLES,
  USER_STATUSES,
} from '@shareplate/common';
import { z } from 'zod';
import { calendarDateSchema } from './impact.schema';

const DAY_MS = 86_400_000;
const dayNumber = (value: string) => Date.parse(`${value}T00:00:00Z`) / DAY_MS;

const reasonSchema = z
  .string()
  .trim()
  .min(5, 'Reason must be at least 5 characters')
  .max(500, 'Reason must be at most 500 characters');

/** A search box value: trimmed, and dropped when empty. */
const searchSchema = z
  .string()
  .trim()
  .max(100)
  .optional()
  .transform((value) => value || undefined);

const pageFields = {
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
};

const rangeIsOrdered = (input: { from?: string; to?: string }) =>
  !input.from || !input.to || input.from <= input.to;
const RANGE_ORDER_MESSAGE = {
  path: ['to'],
  message: 'The end date must be on or after the start date',
};

/** A reason recorded in the audit log for a moderation action (FR-53, FR-56). */
export const adminModerateUserSchema = z.object({ reason: reasonSchema });
export type AdminModerateUserInput = z.infer<typeof adminModerateUserSchema>;

/** `POST /admin/users/:id/suspend`: suspend (default) or ban, always with a reason (FR-53). */
export const adminSuspendUserSchema = adminModerateUserSchema.extend({
  status: z.enum(['suspended', 'banned']).default('suspended'),
});
export type AdminSuspendUserInput = z.infer<typeof adminSuspendUserSchema>;

/** `GET /admin/users`: search by name, email or phone, filter by role and status (FR-53). */
export const adminUsersQuerySchema = z.object({
  q: searchSchema,
  role: z.enum(USER_ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  ...pageFields,
});
export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

/** `GET /admin/listings`: every listing in any status and area (FR-54). */
export const adminListingsQuerySchema = z.object({
  q: searchSchema,
  status: z.enum(LISTING_STATUSES).optional(),
  areaId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  ...pageFields,
});
export type AdminListingsQuery = z.infer<typeof adminListingsQuerySchema>;

/** `DELETE /admin/listings/:id`: removal always carries a reason for the Donor (FR-54). */
export const adminRemoveListingSchema = z.object({ reason: reasonSchema });
export type AdminRemoveListingInput = z.infer<typeof adminRemoveListingSchema>;

/**
 * `GET /admin/analytics` (FR-55): an inclusive date range in Dhaka time (default: the last
 * 30 days) and an optional area.
 */
export const adminAnalyticsQuerySchema = z
  .object({
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    areaId: z.string().uuid().optional(),
  })
  .refine(rangeIsOrdered, RANGE_ORDER_MESSAGE)
  .refine(
    (input) =>
      !input.from || !input.to || dayNumber(input.to) - dayNumber(input.from) + 1 <= MAX_ADMIN_ANALYTICS_DAYS,
    { path: ['from'], message: `Analytics can cover at most ${MAX_ADMIN_ANALYTICS_DAYS} days` },
  );
export type AdminAnalyticsQuery = z.infer<typeof adminAnalyticsQuerySchema>;

/** `GET /admin/audit-logs` (FR-56). */
export const auditLogQuerySchema = z
  .object({
    actorId: z.string().uuid().optional(),
    action: z
      .string()
      .trim()
      .max(60)
      .optional()
      .transform((value) => value || undefined),
    targetType: z.enum(AUDIT_TARGET_TYPES).optional(),
    targetId: z.string().uuid().optional(),
    from: calendarDateSchema.optional(),
    to: calendarDateSchema.optional(),
    ...pageFields,
  })
  .refine(rangeIsOrdered, RANGE_ORDER_MESSAGE);
export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;

/**
 * Reference data (FR-57, NFR-19). Items are deactivated rather than deleted, because
 * listings and the handover ledger keep referring to them.
 */
const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2, 'Use at least 2 characters')
  .max(60)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens');
const nameEnSchema = z.string().trim().min(2, 'Enter the English name').max(80);
const nameBnSchema = z.string().trim().min(1, 'Enter the Bangla name').max(80);

export const categoryInputSchema = z.object({
  slug: slugSchema,
  nameEn: nameEnSchema,
  nameBn: nameBnSchema,
  icon: z
    .string()
    .trim()
    .max(40)
    .nullable()
    .optional()
    .transform((value) => value || null),
  sortOrder: z.coerce.number().int().min(0).max(1000).default(0),
  isActive: z.boolean().default(true),
});

export const allergenInputSchema = z.object({
  slug: slugSchema,
  nameEn: nameEnSchema,
  nameBn: nameBnSchema,
  isActive: z.boolean().default(true),
});

/** Conversion rates apply to handovers confirmed after the change (FR-50). */
export const unitInputSchema = z.object({
  code: slugSchema.pipe(z.string().max(20)),
  nameEn: nameEnSchema,
  nameBn: nameBnSchema,
  mealsPerUnit: z.coerce
    .number({ invalid_type_error: 'Enter the meals per unit' })
    .positive('Meals per unit must be more than 0')
    .max(100_000),
  kgPerUnit: z.coerce
    .number({ invalid_type_error: 'Enter the kilograms per unit' })
    .min(0, 'Kilograms per unit cannot be negative')
    .max(100_000),
  isActive: z.boolean().default(true),
});

/** Areas are in Bangladesh; the centre seeds map views and area search. */
export const areaInputSchema = z.object({
  slug: slugSchema,
  city: z.string().trim().min(2).max(60).default('Dhaka'),
  nameEn: nameEnSchema,
  nameBn: nameBnSchema,
  lat: z.coerce.number().min(20.5, 'Latitude must be in Bangladesh').max(26.7, 'Latitude must be in Bangladesh'),
  lng: z.coerce.number().min(88, 'Longitude must be in Bangladesh').max(92.7, 'Longitude must be in Bangladesh'),
  isActive: z.boolean().default(true),
});

const atLeastOneField = (value: object) => Object.values(value).some((field) => field !== undefined);
const NO_CHANGES = { message: 'Change at least one field' };

/** The `:type` in `/admin/reference-data/:type`. */
export const referenceDataTypeSchema = z.enum(REFERENCE_DATA_TYPES);

export const REFERENCE_DATA_SCHEMAS = {
  categories: {
    create: categoryInputSchema,
    update: categoryInputSchema.partial().refine(atLeastOneField, NO_CHANGES),
  },
  allergens: {
    create: allergenInputSchema,
    update: allergenInputSchema.partial().refine(atLeastOneField, NO_CHANGES),
  },
  units: {
    create: unitInputSchema,
    update: unitInputSchema.partial().refine(atLeastOneField, NO_CHANGES),
  },
  areas: {
    create: areaInputSchema,
    update: areaInputSchema.partial().refine(atLeastOneField, NO_CHANGES),
  },
} as const;

export type CategoryInput = z.infer<typeof categoryInputSchema>;
export type AllergenInput = z.infer<typeof allergenInputSchema>;
export type UnitInput = z.infer<typeof unitInputSchema>;
export type AreaInput = z.infer<typeof areaInputSchema>;
export type ReferenceDataInput = CategoryInput | AllergenInput | UnitInput | AreaInput;

export const contactInquirySchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  phone: z.string().trim().max(20).optional(),
  subject: z.string().trim().min(3).max(200),
  message: z.string().trim().min(10).max(2000),
});

export type ContactInquiryInput = z.infer<typeof contactInquirySchema>;

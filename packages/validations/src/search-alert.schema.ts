import { DIETARY_TAGS } from '@shareplate/common';
import { z } from 'zod';

/**
 * A saved search a Recipient is notified about when a matching listing is published (FR-28).
 * Empty category and dietary lists match any listing.
 */
export const createSearchAlertSchema = z
  .object({
    name: z.string().trim().min(2, 'Give the alert a name').max(80),
    categoryIds: z.array(z.string().uuid()).max(20).default([]),
    dietaryTags: z.array(z.enum(DIETARY_TAGS)).default([]),
    minQuantity: z.number().positive().max(99_999_999).optional(),
    maxDistanceKm: z.number().min(0.5).max(100).default(10),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine((value) => (value.lat === undefined) === (value.lng === undefined), {
    message: 'Latitude and longitude must be provided together',
    path: ['lat'],
  });

export type CreateSearchAlertInput = z.infer<typeof createSearchAlertSchema>;

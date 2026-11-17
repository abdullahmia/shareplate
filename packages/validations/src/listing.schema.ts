import { MAX_LISTING_PHOTOS } from '@shareplate/common';
import { z } from 'zod';

export const createListingSchema = z
  .object({
    title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
    description: z.string().trim().max(1000).optional(),
    categoryId: z.string().uuid('Valid category ID is required'),
    quantity: z.number().positive('Quantity must be greater than 0'),
    unitId: z.string().uuid('Valid unit ID is required'),
    dietaryTags: z.array(z.string().trim()).default([]),
    allergenTags: z.array(z.string().uuid()).default([]),
    storageNotes: z.string().trim().min(2, 'Storage notes are required').max(500),
    preparedAt: z.string().datetime(),
    expiresAt: z.string().datetime(),
    pickupWindowStart: z.string().datetime(),
    pickupWindowEnd: z.string().datetime(),
    autoAcceptFirstClaim: z.boolean().default(false),
    areaId: z.string().uuid('Valid area ID is required'),
    exactAddress: z.string().trim().min(5, 'Exact pickup address is required').max(300),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    pickupInstructions: z.string().trim().max(500).optional(),
    contactPhone: z.string().trim().min(7).max(20),
    photos: z.array(z.string().url()).max(MAX_LISTING_PHOTOS).default([]),
    safetyConfirmed: z.literal(true, {
      errorMap: () => ({ message: 'You must confirm that the food is safe and fresh (NFR-22)' }),
    }),
  })
  .refine((d) => new Date(d.expiresAt) > new Date(d.preparedAt), {
    message: 'Expiry time must be after prepared-at time',
    path: ['expiresAt'],
  })
  .refine((d) => new Date(d.pickupWindowEnd) > new Date(d.pickupWindowStart), {
    message: 'Pickup window end must be after pickup window start',
    path: ['pickupWindowEnd'],
  })
  .refine((d) => new Date(d.pickupWindowEnd) <= new Date(d.expiresAt), {
    message: 'Pickup window must end on or before food expiry time',
    path: ['pickupWindowEnd'],
  });

export type CreateListingInput = z.infer<typeof createListingSchema>;

export const discoverListingsQuerySchema = z.object({
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.5).max(100).default(10),
  categoryId: z.string().uuid().optional(),
  dietaryTags: z.array(z.string()).optional(),
  minQuantity: z.coerce.number().positive().optional(),
  sortBy: z.enum(['distance', 'expires_at']).default('expires_at'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type DiscoverListingsQuery = z.infer<typeof discoverListingsQuerySchema>;

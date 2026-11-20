'use client';

import type { DietaryTag } from '@shareplate/common';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { DiscoverListingsResponse } from '@/lib/types/listings.types';

export interface DiscoverParams {
  lat?: number;
  lng?: number;
  radiusKm: number;
  categoryId?: string;
  dietaryTags: DietaryTag[];
  excludeAllergens: string[];
  minQuantity?: number;
  pickupBefore?: string;
  sortBy: 'distance' | 'expires_at';
  page?: number;
  limit?: number;
}

export function toDiscoverQueryString(params: DiscoverParams): string {
  const query = new URLSearchParams();
  const set = (key: string, value: string | number | undefined) => {
    if (value !== undefined && value !== '') query.set(key, String(value));
  };
  set('lat', params.lat);
  set('lng', params.lng);
  set('radiusKm', params.radiusKm);
  set('categoryId', params.categoryId);
  if (params.dietaryTags.length) set('dietaryTags', params.dietaryTags.join(','));
  if (params.excludeAllergens.length) set('excludeAllergens', params.excludeAllergens.join(','));
  set('minQuantity', params.minQuantity);
  set('pickupBefore', params.pickupBefore);
  // Distance sorting needs a location; fall back to soonest expiry without one
  set('sortBy', params.lat !== undefined ? params.sortBy : 'expires_at');
  set('page', params.page ?? 1);
  set('limit', params.limit ?? 50);
  return query.toString();
}

/** Available listings near a point, filtered and sorted (FR-22, FR-23). */
export function useDiscoverListings(params: DiscoverParams, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.DISCOVER({ ...params }),
    queryFn: () =>
      apiRequest<DiscoverListingsResponse>(`${ENDPOINTS.LISTINGS.DISCOVER}?${toDiscoverQueryString(params)}`),
    placeholderData: keepPreviousData,
    enabled: options.enabled ?? true,
    // Quantities change as claims are accepted; Realtime also refreshes this
    refetchInterval: 60_000,
  });
}

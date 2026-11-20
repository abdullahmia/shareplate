'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { ListingDetail, ListingTemplate } from '@/lib/types/listings.types';

export function useGetListing(listingId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.LISTING_DETAIL(listingId),
    queryFn: () => apiRequest<ListingDetail>(ENDPOINTS.LISTINGS.BY_ID(listingId)),
  });
}

/** Pre-filled payload to repeat a past listing (FR-20); disabled until an id is chosen. */
export function useGetListingTemplate(listingId: string | null) {
  return useQuery({
    queryKey: QUERY_KEYS.LISTING_TEMPLATE(listingId ?? ''),
    queryFn: () => apiRequest<ListingTemplate>(ENDPOINTS.LISTINGS.TEMPLATE(listingId!)),
    enabled: Boolean(listingId),
    // Times are shifted relative to "now" on the server, so always fetch fresh
    staleTime: 0,
    gcTime: 0,
  });
}

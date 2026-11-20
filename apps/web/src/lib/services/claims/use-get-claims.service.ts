'use client';

import type { ClaimStatus } from '@shareplate/common';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { Claim, MyClaimsResponse } from '@/lib/types/claims.types';

/** A Recipient's own claims, or the claims on a Donor's listings (FR-33). */
export function useGetMyClaims({
  statuses,
  page = 1,
  limit = 20,
}: {
  statuses: ClaimStatus[];
  page?: number;
  limit?: number;
}) {
  const params = { statuses, page, limit };
  return useQuery({
    queryKey: QUERY_KEYS.MY_CLAIMS(params),
    queryFn: () =>
      apiRequest<MyClaimsResponse>(
        `${ENDPOINTS.CLAIMS.MY}?${new URLSearchParams({
          ...(statuses.length ? { status: statuses.join(',') } : {}),
          page: String(page),
          limit: String(limit),
        })}`,
      ),
    placeholderData: keepPreviousData,
    // Fallback for when Realtime is unavailable
    refetchInterval: 30_000,
  });
}

/** Every claim on one listing, for its Donor (FR-25). */
export function useGetListingClaims(listingId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.LISTING_CLAIMS(listingId),
    queryFn: () => apiRequest<Claim[]>(ENDPOINTS.LISTINGS.CLAIMS(listingId)),
    enabled: options.enabled ?? true,
    refetchInterval: 30_000,
  });
}

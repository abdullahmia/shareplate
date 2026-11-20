'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { Claim, HandoverDetails } from '@/lib/types/claims.types';

/** One claim, for its Recipient, the listing's Donor or an admin (FR-33). */
export function useGetClaim(claimId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.CLAIM_DETAIL(claimId),
    queryFn: () => apiRequest<Claim>(ENDPOINTS.CLAIMS.BY_ID(claimId)),
    // Fallback for when Realtime is unavailable
    refetchInterval: 30_000,
  });
}

/**
 * Pickup address, contact and (for the Recipient) the handover code, available once the
 * claim is accepted (FR-34, FR-35).
 */
export function useGetHandoverDetails(claimId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.CLAIM_HANDOVER(claimId),
    queryFn: () => apiRequest<HandoverDetails>(ENDPOINTS.CLAIMS.HANDOVER_DETAILS(claimId)),
    enabled: options.enabled ?? true,
    refetchInterval: 30_000,
  });
}

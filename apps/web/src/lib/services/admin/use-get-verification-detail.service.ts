'use client';

import { VERIFICATION_DOC_SIGNED_URL_TTL_SECONDS } from '@shareplate/common';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { VerificationDetail } from '@/lib/types/organizations.types';

/**
 * Organization review detail. Refetched a minute before the 15-minute signed document
 * URLs expire so the embedded preview keeps working during a long review (NFR-12).
 */
export function useGetVerificationDetail(organizationId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_VERIFICATION_DETAIL(organizationId),
    queryFn: () =>
      apiRequest<VerificationDetail>(ENDPOINTS.ADMIN.VERIFICATION_DETAIL(organizationId)),
    refetchInterval: (VERIFICATION_DOC_SIGNED_URL_TTL_SECONDS - 60) * 1000,
  });
}

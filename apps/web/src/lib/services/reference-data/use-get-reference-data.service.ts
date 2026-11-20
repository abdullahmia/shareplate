'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { ReferenceData } from '@/lib/types/listings.types';

/** Active categories, allergen tags, units and areas managed by administrators (FR-57). */
export function useGetReferenceData() {
  return useQuery({
    queryKey: QUERY_KEYS.REFERENCE_DATA,
    queryFn: () => apiRequest<ReferenceData>(ENDPOINTS.REFERENCE_DATA),
    staleTime: 10 * 60 * 1000,
  });
}

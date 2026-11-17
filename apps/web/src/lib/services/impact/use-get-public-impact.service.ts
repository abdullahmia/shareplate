'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';

export interface PublicImpactStats {
  totalMealsShared: number;
  totalKgSaved: number;
  totalHandovers: number;
  activeRecipientOrgs: number;
}

export function useGetPublicImpact() {
  return useQuery({
    queryKey: QUERY_KEYS.PUBLIC_IMPACT,
    queryFn: () => apiRequest<PublicImpactStats>(ENDPOINTS.IMPACT.PUBLIC),
  });
}

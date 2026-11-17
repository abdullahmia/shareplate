'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';

export function useGetMyImpact() {
  return useQuery({
    queryKey: QUERY_KEYS.MY_IMPACT,
    queryFn: () => apiRequest(ENDPOINTS.IMPACT.ME),
  });
}

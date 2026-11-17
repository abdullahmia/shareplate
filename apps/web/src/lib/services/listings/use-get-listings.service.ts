'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';

export function useGetListings() {
  return useQuery({
    queryKey: QUERY_KEYS.LISTINGS,
    queryFn: () => apiRequest(ENDPOINTS.LISTINGS.DISCOVER),
  });
}

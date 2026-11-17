'use client';

import type { AuthenticatedUser } from '@shareplate/common';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';

export function useGetMe() {
  return useQuery({
    queryKey: QUERY_KEYS.ME,
    queryFn: () => apiRequest<AuthenticatedUser>(ENDPOINTS.USERS.ME),
  });
}

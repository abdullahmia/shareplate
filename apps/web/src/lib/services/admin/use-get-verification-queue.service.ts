'use client';

import type { AdminVerificationQueueQuery } from '@shareplate/validations';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { VerificationQueueResponse } from '@/lib/types/organizations.types';

export function useGetVerificationQueue(params: AdminVerificationQueueQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_VERIFICATION_QUEUE(params),
    placeholderData: keepPreviousData,
    queryFn: () => {
      const search = new URLSearchParams({
        page: String(params.page),
        limit: String(params.limit),
      });
      if (params.status) search.set('status', params.status);
      if (params.orgRole) search.set('orgRole', params.orgRole);
      return apiRequest<VerificationQueueResponse>(`${ENDPOINTS.ADMIN.VERIFICATIONS}?${search}`);
    },
  });
}

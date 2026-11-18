'use client';

import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ApiClientError } from '@/lib/config/api-error.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { MyOrganization } from '@/lib/types/organizations.types';

/**
 * Current user's organization, or `null` when none has been submitted yet (404).
 */
export function useGetMyOrganization(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.MY_ORGANIZATION,
    enabled: options.enabled ?? true,
    queryFn: async () => {
      try {
        return await apiRequest<MyOrganization>(ENDPOINTS.ORGANIZATIONS.ME);
      } catch (err) {
        if (err instanceof ApiClientError && err.statusCode === 404) {
          return null;
        }
        throw err;
      }
    },
  });
}

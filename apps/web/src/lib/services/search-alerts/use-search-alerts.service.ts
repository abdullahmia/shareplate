'use client';

import type { CreateSearchAlertInput } from '@shareplate/validations';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { SearchAlert } from '@/lib/types/claims.types';

/** Saved search alerts (FR-28). */
export function useGetSearchAlerts(options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.SEARCH_ALERTS,
    queryFn: () => apiRequest<SearchAlert[]>(ENDPOINTS.SEARCH_ALERTS.BASE),
    enabled: options.enabled ?? true,
  });
}

export function useCreateSearchAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateSearchAlertInput) =>
      apiRequest<SearchAlert>(ENDPOINTS.SEARCH_ALERTS.BASE, { method: 'POST', body }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.SEARCH_ALERTS }),
  });
}

export function useDeleteSearchAlert() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: true }>(ENDPOINTS.SEARCH_ALERTS.BY_ID(id), { method: 'DELETE' }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.SEARCH_ALERTS }),
  });
}

'use client';

import type { UpdateNotificationPreferencesInput } from '@shareplate/validations';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type {
  NotificationPreference,
  NotificationsResponse,
} from '@/lib/types/notifications.types';

/**
 * The user's notifications, newest first (FR-37). Realtime refreshes it as rows arrive;
 * polling every 30 seconds is the fallback (NFR-03, Sec 4.4).
 */
export function useGetNotifications(
  { unreadOnly = false, page = 1, limit = 20 }: { unreadOnly?: boolean; page?: number; limit?: number } = {},
  options: { enabled?: boolean } = {},
) {
  const params = { unreadOnly, page, limit };
  return useQuery({
    queryKey: QUERY_KEYS.NOTIFICATION_LIST(params),
    queryFn: () =>
      apiRequest<NotificationsResponse>(
        `${ENDPOINTS.NOTIFICATIONS.BASE}?${new URLSearchParams({
          unreadOnly: String(unreadOnly),
          page: String(page),
          limit: String(limit),
        })}`,
      ),
    placeholderData: keepPreviousData,
    refetchInterval: 30_000,
    enabled: options.enabled ?? true,
  });
}

function useNotificationMutation<TVariables>(request: (variables: TVariables) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.NOTIFICATIONS });
    },
  });
}

export function useMarkNotificationRead() {
  return useNotificationMutation((id: string) =>
    apiRequest(ENDPOINTS.NOTIFICATIONS.READ(id), { method: 'POST' }),
  );
}

export function useMarkAllNotificationsRead() {
  return useNotificationMutation((_: void) =>
    apiRequest(ENDPOINTS.NOTIFICATIONS.READ_ALL, { method: 'POST' }),
  );
}

/** Per-event channel matrix with defaults filled in (FR-42). */
export function useGetNotificationPreferences() {
  return useQuery({
    queryKey: QUERY_KEYS.NOTIFICATION_PREFERENCES,
    queryFn: () => apiRequest<NotificationPreference[]>(ENDPOINTS.NOTIFICATIONS.PREFERENCES),
  });
}

export function useUpdateNotificationPreferences() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateNotificationPreferencesInput) =>
      apiRequest<NotificationPreference[]>(ENDPOINTS.NOTIFICATIONS.PREFERENCES, { method: 'PUT', body }),
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.NOTIFICATION_PREFERENCES, data);
    },
  });
}

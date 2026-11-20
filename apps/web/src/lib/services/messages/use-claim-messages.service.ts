'use client';

import type { SendClaimMessageInput } from '@shareplate/validations';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { ClaimMessage, ClaimMessagesResponse } from '@/lib/types/notifications.types';

/** Chat history of a claim (FR-41); Realtime pushes new messages, polling is the fallback. */
export function useGetClaimMessages(claimId: string, options: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.CLAIM_MESSAGES(claimId),
    queryFn: () => apiRequest<ClaimMessagesResponse>(ENDPOINTS.CLAIMS.MESSAGES(claimId)),
    enabled: options.enabled ?? true,
    refetchInterval: 30_000,
  });
}

export function useSendClaimMessage(claimId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: SendClaimMessageInput) =>
      apiRequest<ClaimMessage>(ENDPOINTS.CLAIMS.MESSAGES(claimId), { method: 'POST', body }),
    onSuccess: (message) => {
      queryClient.setQueryData<ClaimMessagesResponse>(QUERY_KEYS.CLAIM_MESSAGES(claimId), (current) =>
        current && !current.items.some((m) => m.id === message.id)
          ? { ...current, items: [...current.items, message] }
          : current,
      );
    },
  });
}

/** Marks the other party's messages, and their message notifications, as read. */
export function useMarkClaimMessagesRead(claimId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest<{ updated: number }>(ENDPOINTS.CLAIMS.MESSAGES_READ(claimId), { method: 'POST' }),
    onSuccess: ({ updated }) => {
      if (updated > 0) void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.NOTIFICATIONS });
    },
  });
}

'use client';

import type { DeactivateAccountInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { useSessionStore } from '@/lib/stores/session.store';

export function useDeactivateAccount() {
  const clearSession = useSessionStore((s) => s.clearSession);

  return useMutation({
    mutationFn: (body: DeactivateAccountInput) =>
      apiRequest<{
        id: string;
        status: 'deactivated';
        deletionRequestedAt: string | null;
        deactivatedAt: string;
      }>(ENDPOINTS.USERS.DEACTIVATE, {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      clearSession();
    },
  });
}

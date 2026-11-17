'use client';

import { useMutation } from '@tanstack/react-query';
import { useSessionStore } from '@/lib/stores/session.store';

export function useLogout() {
  const clearSession = useSessionStore((s) => s.clearSession);

  return useMutation({
    mutationFn: async () => {
      clearSession();
    },
  });
}

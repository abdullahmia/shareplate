'use client';

import type { LoginInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { useSessionStore } from '@/lib/stores/session.store';
import type { LoginResponse } from '@/lib/types/auth.types';

/** Signs in and stores the session, so later API calls are authenticated (FR-03). */
export function useLogin() {
  const setSession = useSessionStore((s) => s.setSession);

  return useMutation({
    mutationFn: (body: LoginInput) =>
      apiRequest<LoginResponse>(ENDPOINTS.AUTH.LOGIN, {
        method: 'POST',
        body,
      }),
    onSuccess: (data) => {
      setSession(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
    },
  });
}

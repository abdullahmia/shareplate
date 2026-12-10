'use client';

import type { AuthenticatedUser } from '@shareplate/common';
import type { GoogleOAuthCallbackInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { useSessionStore } from '@/lib/stores/session.store';

export function useGoogleOAuth() {
  const setSession = useSessionStore((s) => s.setSession);

  return useMutation({
    mutationFn: (body: GoogleOAuthCallbackInput) =>
      apiRequest<{ accessToken: string; user: AuthenticatedUser }>(
        ENDPOINTS.AUTH.GOOGLE_CALLBACK,
        {
          method: 'POST',
          body,
        },
      ),
    onSuccess: (data) => {
      setSession(data.user, { accessToken: data.accessToken });
    },
  });
}

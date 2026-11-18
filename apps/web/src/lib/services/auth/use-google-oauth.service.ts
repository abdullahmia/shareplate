'use client';

import type { AuthenticatedUser } from '@shareplate/common';
import type { GoogleOAuthCallbackInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export function useGoogleOAuth() {
  return useMutation({
    mutationFn: (body: GoogleOAuthCallbackInput) =>
      apiRequest<{ accessToken: string; user: AuthenticatedUser }>(
        ENDPOINTS.AUTH.GOOGLE_CALLBACK,
        {
          method: 'POST',
          body,
        },
      ),
  });
}

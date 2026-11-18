'use client';

import type { PasswordResetRequestInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export function usePasswordResetRequest() {
  return useMutation({
    mutationFn: (body: PasswordResetRequestInput) =>
      apiRequest<{ identifier: string; resetSent: boolean }>(
        ENDPOINTS.AUTH.PASSWORD_RESET_REQUEST,
        {
          method: 'POST',
          body,
        },
      ),
  });
}

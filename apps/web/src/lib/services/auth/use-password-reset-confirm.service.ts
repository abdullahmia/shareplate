'use client';

import type { PasswordResetConfirmInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export function usePasswordResetConfirm() {
  return useMutation({
    mutationFn: (body: PasswordResetConfirmInput) =>
      apiRequest<{ passwordReset: boolean }>(ENDPOINTS.AUTH.PASSWORD_RESET_CONFIRM, {
        method: 'POST',
        body,
      }),
  });
}

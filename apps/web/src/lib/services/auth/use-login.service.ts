'use client';

import type { LoginInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export function useLogin() {
  return useMutation({
    mutationFn: (body: LoginInput) =>
      apiRequest(ENDPOINTS.AUTH.LOGIN, {
        method: 'POST',
        body,
      }),
  });
}

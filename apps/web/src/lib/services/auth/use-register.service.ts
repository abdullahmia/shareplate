'use client';

import type { RegisterInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export function useRegister() {
  return useMutation({
    mutationFn: (body: RegisterInput) =>
      apiRequest(ENDPOINTS.AUTH.REGISTER, {
        method: 'POST',
        body,
      }),
  });
}

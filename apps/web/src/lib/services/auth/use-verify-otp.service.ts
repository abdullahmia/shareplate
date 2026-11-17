'use client';

import type { VerifyOtpInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export function useVerifyOtp() {
  return useMutation({
    mutationFn: (body: VerifyOtpInput) =>
      apiRequest(ENDPOINTS.AUTH.VERIFY_OTP, {
        method: 'POST',
        body,
      }),
  });
}

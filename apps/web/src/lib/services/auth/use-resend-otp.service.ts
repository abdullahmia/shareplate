'use client';

import type { ResendOtpInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export function useResendOtp() {
  return useMutation({
    mutationFn: (body: ResendOtpInput) =>
      apiRequest<{ identifier: string; otpSent: boolean }>(ENDPOINTS.AUTH.RESEND_OTP, {
        method: 'POST',
        body,
      }),
  });
}

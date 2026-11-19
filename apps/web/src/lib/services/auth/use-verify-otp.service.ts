'use client';

import type { VerifyOtpInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { useSessionStore } from '@/lib/stores/session.store';
import type { VerifyOtpResponse } from '@/lib/types/auth.types';

/** Verifies the sign-up OTP and, when Supabase issues a session, signs the user in (FR-02). */
export function useVerifyOtp() {
  const setSession = useSessionStore((s) => s.setSession);

  return useMutation({
    mutationFn: (body: VerifyOtpInput) =>
      apiRequest<VerifyOtpResponse>(ENDPOINTS.AUTH.VERIFY_OTP, {
        method: 'POST',
        body,
      }),
    onSuccess: (data) => {
      if (data.accessToken) {
        setSession(data.user, { accessToken: data.accessToken, refreshToken: data.refreshToken });
      }
    },
  });
}

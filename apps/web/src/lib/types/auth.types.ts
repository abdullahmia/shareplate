import type { AuthenticatedUser } from '@shareplate/common';

/** `POST /auth/login` response. */
export interface LoginResponse {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: AuthenticatedUser;
}

/** `POST /auth/verify-otp` response; the session is absent when Supabase does not issue one. */
export interface VerifyOtpResponse {
  verified: true;
  accessToken: string | null;
  refreshToken: string | null;
  user: AuthenticatedUser;
}

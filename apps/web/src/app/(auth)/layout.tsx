import * as React from 'react';
import { AuthLayout } from '@/lib/components/auth/auth-layout.component';

/** Shared split-screen shell of sign-in, registration, OTP verification and password reset. */
export default function AuthPagesLayout({ children }: { children: React.ReactNode }) {
  return <AuthLayout>{children}</AuthLayout>;
}

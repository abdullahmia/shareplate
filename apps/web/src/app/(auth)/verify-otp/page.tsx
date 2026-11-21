import type { Metadata } from 'next';
import * as React from 'react';
import { OtpVerifyForm } from '@/lib/components/auth/otp-verify-form.component';

export const metadata: Metadata = { title: 'Verify Your Account' };

export default function VerifyOtpPage() {
  return <OtpVerifyForm />;
}

import type { Metadata } from 'next';
import * as React from 'react';
import { ForgotPasswordForm } from '@/lib/components/auth/forgot-password-form.component';

export const metadata: Metadata = { title: 'Reset Your Password' };

export default function ForgotPasswordPage() {
  return <ForgotPasswordForm />;
}

import type { Metadata } from 'next';
import * as React from 'react';
import { LoginForm } from '@/lib/components/auth/login-form.component';

export const metadata: Metadata = { title: 'Sign in' };

export default function LoginPage() {
  return <LoginForm />;
}

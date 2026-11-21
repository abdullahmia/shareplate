import type { Metadata } from 'next';
import * as React from 'react';
import { RegisterForm } from '@/lib/components/auth/register-form.component';

export const metadata: Metadata = { title: 'Create an Account' };

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const { role } = await searchParams;
  // `?role=recipient` comes from the public pages' "Register as Recipient NGO" links
  const defaultRole = role === 'recipient' ? 'recipient' : 'donor';

  return <RegisterForm defaultRole={defaultRole} />;
}

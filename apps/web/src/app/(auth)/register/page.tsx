import * as React from 'react';
import { RegisterForm } from '@/lib/components/auth/register-form.component';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<{ role?: string | string[] }>;
}) {
  const { role } = await searchParams;
  // `?role=recipient` comes from the public pages' "Register as Recipient NGO" links
  const defaultRole = role === 'recipient' ? 'recipient' : 'donor';

  return (
    <main id="main-content" className="mx-auto max-w-lg px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Create a Shareplat Account</CardTitle>
        </CardHeader>
        <CardContent>
          <RegisterForm defaultRole={defaultRole} />
        </CardContent>
      </Card>
    </main>
  );
}

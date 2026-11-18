import * as React from 'react';
import { RegisterForm } from '@/lib/components/auth/register-form.component';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';

export default function RegisterPage() {
  return (
    <main id="main-content" className="mx-auto max-w-lg px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Create a Shareplat Account</CardTitle>
        </CardHeader>
        <CardContent>
          <RegisterForm />
        </CardContent>
      </Card>
    </main>
  );
}

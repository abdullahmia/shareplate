import * as React from 'react';
import { ForgotPasswordForm } from '@/lib/components/auth/forgot-password-form.component';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';

export default function ForgotPasswordPage() {
  return (
    <main id="main-content" className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Reset Your Password</CardTitle>
        </CardHeader>
        <CardContent>
          <ForgotPasswordForm />
        </CardContent>
      </Card>
    </main>
  );
}

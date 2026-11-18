import * as React from 'react';
import { OtpVerifyForm } from '@/lib/components/auth/otp-verify-form.component';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';

export default function VerifyOtpPage() {
  return (
    <main id="main-content" className="mx-auto max-w-md px-4 py-10">
      <Card>
        <CardHeader>
          <CardTitle>Verify One-Time Password (OTP)</CardTitle>
        </CardHeader>
        <CardContent>
          <OtpVerifyForm />
        </CardContent>
      </Card>
    </main>
  );
}

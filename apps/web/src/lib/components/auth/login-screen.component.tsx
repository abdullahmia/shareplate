'use client';

import * as React from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';
import { LoginBrandPanel } from './login-brand-panel.component';
import { LoginForm } from './login-form.component';

export function LoginScreen() {
  return (
    <div className="mx-auto grid max-w-4xl grid-cols-1 gap-6 py-8 md:grid-cols-2">
      <LoginBrandPanel />
      <Card>
        <CardHeader>
          <CardTitle>Sign In to Shareplat</CardTitle>
        </CardHeader>
        <CardContent>
          <LoginForm />
        </CardContent>
      </Card>
    </div>
  );
}

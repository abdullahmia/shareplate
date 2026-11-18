import * as React from 'react';
import { LoginScreen } from '@/lib/components/auth/login-screen.component';

export default function LoginPage() {
  return (
    <main id="main-content" className="min-h-screen bg-slate-50 px-4 py-8">
      <LoginScreen />
    </main>
  );
}

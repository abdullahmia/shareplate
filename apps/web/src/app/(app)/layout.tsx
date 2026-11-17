import * as React from 'react';
import { AppShell } from '@/lib/components/shell/app-shell.component';

export default function AuthenticatedAppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

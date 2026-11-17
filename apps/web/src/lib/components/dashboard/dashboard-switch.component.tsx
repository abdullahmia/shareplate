'use client';

import * as React from 'react';
import { useSessionStore } from '@/lib/stores/session.store';
import { AdminDashboard } from './admin-dashboard.component';
import { DonorDashboard } from './donor-dashboard.component';
import { RecipientDashboard } from './recipient-dashboard.component';

/**
 * Renders the appropriate role home dashboard (UI-2: Donor, Recipient, or Administrator).
 */
export function DashboardSwitch() {
  const user = useSessionStore((s) => s.user);
  const role = user?.role ?? 'donor';

  if (role === 'admin') {
    return <AdminDashboard />;
  }

  if (role === 'recipient') {
    return <RecipientDashboard />;
  }

  return <DonorDashboard />;
}

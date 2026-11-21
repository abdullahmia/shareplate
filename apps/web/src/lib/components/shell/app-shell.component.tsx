'use client';

import * as React from 'react';
import { SessionGate } from '@/lib/components/auth/session-gate.component';
import { useRealtimeClaims } from '@/lib/hooks/use-realtime-claims.hook';
import { useRealtimeNotifications } from '@/lib/hooks/use-realtime-notifications.hook';
import { MobileNav } from './mobile-nav.component';
import { Sidebar } from './sidebar.component';
import { Topbar } from './topbar.component';

/** Keeps claims, listings and notifications live while signed in (UC-04, NFR-03). */
function RealtimeSync() {
  useRealtimeClaims();
  useRealtimeNotifications();
  return null;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full min-w-[360px] bg-stone-50 text-stone-900">
      <RealtimeSync />
      <Sidebar />
      <MobileNav />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main id="main-content" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <SessionGate>{children}</SessionGate>
        </main>
      </div>
    </div>
  );
}

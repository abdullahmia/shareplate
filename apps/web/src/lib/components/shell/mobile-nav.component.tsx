'use client';

import * as React from 'react';
import { useSidebar } from '@/lib/hooks/use-sidebar.hook';
import { Sheet } from '@/lib/ui/sheet.ui';
import { NavList } from './nav-list.component';

export function MobileNav() {
  const { sidebarOpen, setSidebarOpen } = useSidebar();

  return (
    <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen} title="Navigation">
      <NavList />
    </Sheet>
  );
}

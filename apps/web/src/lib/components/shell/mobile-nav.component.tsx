'use client';

import * as React from 'react';
import { useSidebar } from '@/lib/hooks/use-sidebar.hook';
import { useUiStore } from '@/lib/stores/ui.store';
import { Sheet } from '@/lib/ui/sheet.ui';
import { NavList } from './nav-list.component';
import { SidebarAccount } from './sidebar-account.component';

export function MobileNav() {
  const { sidebarOpen, setSidebarOpen } = useSidebar();
  const nav = useUiStore((s) => s.dictionary.publicNav);

  return (
    <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen} title={nav.menuTitle} closeLabel={nav.closeMenu} side="left">
      <div className="flex min-h-[calc(100%-3rem)] flex-col gap-6">
        <div className="flex-1">
          <NavList onNavigate={() => setSidebarOpen(false)} />
        </div>
        <SidebarAccount />
      </div>
    </Sheet>
  );
}

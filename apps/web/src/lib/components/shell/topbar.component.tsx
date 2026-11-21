'use client';

import { Menu } from 'lucide-react';
import * as React from 'react';
import { useSidebar } from '@/lib/hooks/use-sidebar.hook';
import { BrandMark } from './brand-mark.component';
import { LanguageSwitcher } from './language-switcher.component';
import { NotificationsBell } from './notifications-bell.component';
import { UserMenu } from './user-menu.component';

export function Topbar() {
  const { toggleSidebar } = useSidebar();

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-stone-900/8 bg-white/90 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={toggleSidebar}
          aria-label="Open navigation menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-stone-900/12 text-stone-700 transition-colors duration-150 ease-calm hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 md:hidden"
        >
          <Menu aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px]" />
        </button>
        <div className="md:hidden">
          <BrandMark compact />
        </div>
      </div>
      <div className="flex items-center gap-2 sm:gap-3">
        <LanguageSwitcher />
        <NotificationsBell />
        <div className="md:hidden">
          <UserMenu />
        </div>
      </div>
    </header>
  );
}

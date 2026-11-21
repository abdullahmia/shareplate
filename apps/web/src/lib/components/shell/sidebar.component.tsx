'use client';

import * as React from 'react';
import { BrandMark } from './brand-mark.component';
import { NavList } from './nav-list.component';
import { SidebarAccount } from './sidebar-account.component';

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-r border-stone-900/8 bg-white px-3 pb-3 md:flex">
      <div className="flex h-16 shrink-0 items-center px-3">
        <BrandMark />
      </div>
      <div className="flex-1 overflow-y-auto py-4">
        <NavList />
      </div>
      <SidebarAccount />
    </aside>
  );
}

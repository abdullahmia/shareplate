'use client';

import * as React from 'react';
import { BrandMark } from './brand-mark.component';
import { NavList } from './nav-list.component';

export function Sidebar() {
  return (
    <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white p-4 md:flex md:flex-col">
      <div className="mb-6 px-2">
        <BrandMark />
      </div>
      <div className="flex-1">
        <NavList />
      </div>
    </aside>
  );
}

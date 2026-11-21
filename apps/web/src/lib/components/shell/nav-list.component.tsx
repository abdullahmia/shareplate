'use client';

import * as React from 'react';
import { NAV_ITEMS } from '@/lib/constants/nav.constants';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { NavLink } from './nav-link.component';

export function NavList() {
  const user = useSessionStore((s) => s.user);
  const dictionary = useUiStore((s) => s.dictionary);
  const activeRole = user?.role ?? 'donor';

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(activeRole));

  return (
    <nav aria-label="Main navigation" className="space-y-0.5">
      {visibleItems.map((item) => (
        <NavLink key={item.href} href={item.href} label={dictionary.nav[item.key]} />
      ))}
    </nav>
  );
}

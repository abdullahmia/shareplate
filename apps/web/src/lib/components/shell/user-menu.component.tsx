'use client';

import Link from 'next/link';
import * as React from 'react';
import { ROLE_LABELS } from '@/lib/constants/roles.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Avatar } from '@/lib/ui/avatar.ui';

export function UserMenu() {
  const user = useSessionStore((s) => s.user);
  const locale = useUiStore((s) => s.locale);

  if (!user) {
    return (
      <Link
        href={ROUTES.LOGIN}
        className="inline-flex h-9 items-center rounded-lg bg-stone-900 px-3 text-sm font-medium text-white transition-colors duration-150 ease-calm hover:bg-stone-800"
      >
        {locale === 'bn' ? 'লগইন' : 'Sign in'}
      </Link>
    );
  }

  return (
    <Link
      href={ROUTES.PROFILE}
      className="inline-flex items-center gap-2.5 rounded-lg p-1 pr-2 transition-colors duration-150 ease-calm hover:bg-stone-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <Avatar name={user.name} />
      <div className="hidden text-left sm:block">
        <p className="text-[13px] font-medium leading-4 text-stone-900">{user.name}</p>
        <p className="text-xs leading-4 text-stone-500">{ROLE_LABELS[user.role][locale]}</p>
      </div>
    </Link>
  );
}

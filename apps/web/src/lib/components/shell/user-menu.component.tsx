'use client';

import Link from 'next/link';
import * as React from 'react';
import { ROLE_LABELS } from '@/lib/constants/roles.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Avatar } from '@/lib/ui/avatar.ui';
import { Badge } from '@/lib/ui/badge.ui';

export function UserMenu() {
  const user = useSessionStore((s) => s.user);
  const locale = useUiStore((s) => s.locale);

  if (!user) {
    return (
      <Link
        href={ROUTES.LOGIN}
        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
      >
        {locale === 'bn' ? 'লগইন' : 'Sign In'}
      </Link>
    );
  }

  return (
    <Link href={ROUTES.PROFILE} className="inline-flex items-center gap-2.5">
      <Avatar name={user.name} />
      <div className="hidden text-left sm:block">
        <p className="text-xs font-semibold text-slate-900">{user.name}</p>
        <Badge variant="default" className="text-[10px]">
          {ROLE_LABELS[user.role][locale]}
        </Badge>
      </div>
    </Link>
  );
}

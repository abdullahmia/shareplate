'use client';

import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { ROLE_LABELS } from '@/lib/constants/roles.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useLogout } from '@/lib/services/auth/use-logout.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Avatar } from '@/lib/ui/avatar.ui';

/** Signed-in user and the sign-out action, at the foot of the sidebar and the mobile menu. */
export function SidebarAccount() {
  const user = useSessionStore((s) => s.user);
  const locale = useUiStore((s) => s.locale);
  const signOutLabel = useUiStore((s) => s.dictionary.nav.logout);
  const logout = useLogout();
  const router = useRouter();

  if (!user) return null;

  const signOut = async () => {
    await logout.mutateAsync();
    router.replace(ROUTES.LOGIN);
  };

  return (
    <div className="flex items-center gap-2 border-t border-stone-900/8 pt-3">
      <Link
        href={ROUTES.PROFILE}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg p-2 transition-colors duration-150 ease-calm hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <Avatar name={user.name} />
        <span className="min-w-0">
          <span className="block truncate text-[13px] font-medium leading-5 text-stone-900">{user.name}</span>
          <span className="block truncate text-xs leading-4 text-stone-500">{ROLE_LABELS[user.role][locale]}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={() => void signOut()}
        aria-label={signOutLabel}
        title={signOutLabel}
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-500 transition-colors duration-150 ease-calm hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <LogOut aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px]" />
      </button>
    </div>
  );
}

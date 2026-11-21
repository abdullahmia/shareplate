'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export function NavLink({ href, label }: { href: string; label: string }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);

  return (
    <Link
      href={href}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex h-9 items-center rounded-lg px-3 text-sm transition-colors duration-150 ease-calm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
        active
          ? 'bg-stone-100 font-medium text-stone-900 shadow-[inset_0_0_0_1px_rgb(28_25_23/0.06)]'
          : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900',
      )}
    >
      {label}
    </Link>
  );
}

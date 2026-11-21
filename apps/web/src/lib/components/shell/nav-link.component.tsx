'use client';

import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export function NavLink({
  href,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors duration-150 ease-calm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
        active
          ? 'bg-stone-100 font-medium text-stone-900 shadow-[inset_0_0_0_1px_rgb(28_25_23/0.06)]'
          : 'text-stone-600 hover:bg-stone-50 hover:text-stone-900',
      )}
    >
      <Icon
        aria-hidden="true"
        strokeWidth={1.5}
        className={cn(
          'h-[18px] w-[18px] shrink-0 transition-colors duration-150 ease-calm',
          active ? 'text-emerald-700' : 'text-stone-400 group-hover:text-stone-600',
        )}
      />
      <span className="truncate">{label}</span>
    </Link>
  );
}

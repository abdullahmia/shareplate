'use client';

import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { cn } from '@/lib/utils/cn.utils';

/** Logo linking home. `light` is for dark backgrounds; `compact` hides the wordmark on small screens. */
export function BrandMark({ variant = 'default', compact = false }: { variant?: 'default' | 'light'; compact?: boolean }) {
  const dictionary = useUiStore((s) => s.dictionary);
  const light = variant === 'light';

  return (
    <Link
      href={ROUTES.HOME}
      className={cn(
        'inline-flex items-center gap-2.5 rounded-lg text-[17px] font-medium focus-visible:outline-none focus-visible:ring-2',
        light ? 'text-white focus-visible:ring-white' : 'text-stone-900 focus-visible:ring-emerald-700',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-7 w-7 items-center justify-center rounded-md text-xs font-medium',
          light ? 'bg-white text-emerald-800' : 'bg-emerald-700 text-white',
        )}
      >
        SP
      </span>
      <span className={cn(compact && 'sr-only sm:not-sr-only')}>{dictionary.brand.name}</span>
    </Link>
  );
}

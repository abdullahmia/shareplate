'use client';

import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { cn } from '@/lib/utils/cn.utils';

/** Logo linking home. `light` is for dark backgrounds. */
export function BrandMark({ variant = 'default' }: { variant?: 'default' | 'light' }) {
  const dictionary = useUiStore((s) => s.dictionary);
  const light = variant === 'light';

  return (
    <Link
      href={ROUTES.HOME}
      className={cn(
        'inline-flex items-center gap-2 rounded-lg text-lg font-bold tracking-tight focus-visible:outline-none focus-visible:ring-2',
        light ? 'text-white focus-visible:ring-white' : 'text-emerald-700 focus-visible:ring-emerald-700',
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold',
          light ? 'bg-white text-emerald-800' : 'bg-emerald-700 text-white',
        )}
      >
        SP
      </span>
      <span>{dictionary.brand.name}</span>
    </Link>
  );
}

'use client';

import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';

export function BrandMark() {
  const dictionary = useUiStore((s) => s.dictionary);

  return (
    <Link
      href={ROUTES.HOME}
      className="inline-flex items-center gap-2 text-lg font-bold tracking-tight text-emerald-700"
    >
      <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-700 text-sm font-bold text-white">
        SP
      </span>
      <span>{dictionary.brand.name}</span>
    </Link>
  );
}

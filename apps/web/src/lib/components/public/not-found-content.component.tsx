'use client';

import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { buttonClassName } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';

export function NotFoundContent() {
  const notFound = useUiStore((s) => s.dictionary.notFound);

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center p-6 text-center"
    >
      <h1 className="font-display text-4xl font-medium text-stone-900">{notFound.title}</h1>
      <p className="mt-3 max-w-sm text-[15px] leading-6 text-stone-600">{notFound.body}</p>
      <Link
        href={ROUTES.HOME}
        className={cn(buttonClassName(), 'mt-8')}
      >
        {notFound.cta}
      </Link>
    </main>
  );
}

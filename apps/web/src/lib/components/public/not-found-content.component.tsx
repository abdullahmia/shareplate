'use client';

import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';

export function NotFoundContent() {
  const notFound = useUiStore((s) => s.dictionary.notFound);

  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-col items-center justify-center p-6 text-center"
    >
      <h1 className="text-3xl font-bold text-slate-900">{notFound.title}</h1>
      <p className="mt-2 text-sm text-slate-600">{notFound.body}</p>
      <Link
        href={ROUTES.HOME}
        className="mt-6 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
      >
        {notFound.cta}
      </Link>
    </main>
  );
}

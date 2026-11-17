'use client';

import Link from 'next/link';
import * as React from 'react';
import { BrandMark } from '@/lib/components/shell/brand-mark.component';
import { LanguageSwitcher } from '@/lib/components/shell/language-switcher.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';

export default function HomePage() {
  const dictionary = useUiStore((s) => s.dictionary);

  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-200 px-4 py-4 sm:px-8">
        <div className="mx-auto flex max-w-6xl items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-3">
            <LanguageSwitcher />
            <Link
              href={ROUTES.LOGIN}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-50"
            >
              {dictionary.nav.login}
            </Link>
            <Link
              href={ROUTES.REGISTER}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {dictionary.nav.register}
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-8">
        <section className="text-center">
          <h1 className="mx-auto max-w-3xl text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            {dictionary.home.heroTitle}
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-600 sm:text-lg">
            {dictionary.home.heroSubtitle}
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-4">
            <Link
              href={ROUTES.REGISTER}
              className="rounded-xl bg-emerald-600 px-6 py-3 text-base font-semibold text-white hover:bg-emerald-700"
            >
              {dictionary.home.donateCta}
            </Link>
            <Link
              href={ROUTES.REGISTER}
              className="rounded-xl border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-800 hover:bg-slate-50"
            >
              {dictionary.home.recipientCta}
            </Link>
          </div>
        </section>

        <section aria-label="Platform impact statistics" className="mt-14 grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Card>
            <CardHeader>
              <CardTitle>{dictionary.home.statsMeals}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-emerald-700">0</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{dictionary.home.statsKg}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-emerald-700">0 kg</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{dictionary.home.statsHandovers}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-slate-900">0</CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>{dictionary.home.statsOrgs}</CardTitle>
            </CardHeader>
            <CardContent className="text-3xl font-bold text-slate-900">0</CardContent>
          </Card>
        </section>
      </main>
    </div>
  );
}

'use client';

import { ArrowRight, ClipboardCheck, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { PublicImpactBanner } from '@/lib/components/impact/public-impact-banner.component';
import { REGISTER_AS } from '@/lib/constants/public-pages.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import type { PublicImpactStats } from '@/lib/types/impact.types';
import { formatNumber } from '@/lib/utils/number.utils';

const TRUST_ICONS = [ShieldCheck, ClipboardCheck, Lock, KeyRound];

export const primaryCtaClass =
  'inline-flex min-h-11 items-center justify-center rounded-xl bg-emerald-700 px-6 py-3 text-base font-semibold text-white shadow-sm hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';
export const secondaryCtaClass =
  'inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-base font-semibold text-slate-800 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2';

/** The dual "donate / register as recipient" calls to action (FR-58). */
export function RegisterCtas({ className }: { className?: string }) {
  const home = useUiStore((s) => s.dictionary.home);
  return (
    <div className={className ?? 'flex flex-col justify-center gap-3 sm:flex-row'}>
      <Link href={REGISTER_AS.donor} className={primaryCtaClass}>
        {home.donateCta}
      </Link>
      <Link href={REGISTER_AS.recipient} className={secondaryCtaClass}>
        {home.recipientCta}
      </Link>
    </div>
  );
}

/** Home page (`/`): hero, live impact (FR-52), three-step summary and trust badges. */
export function HomePage({ initialStats }: { initialStats?: PublicImpactStats | null }) {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const { home } = dictionary;

  return (
    <>
      <section className="bg-gradient-to-b from-emerald-50 to-white px-4 pb-14 pt-12 sm:px-6 sm:pt-20">
        <div className="mx-auto max-w-4xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wide text-emerald-800">{home.heroEyebrow}</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">{home.heroTitle}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-slate-700 sm:text-lg">{home.heroSubtitle}</p>
          <RegisterCtas className="mt-8 flex flex-col justify-center gap-3 sm:flex-row" />
        </div>
      </section>

      <div className="mx-auto max-w-6xl space-y-16 px-4 py-12 sm:px-6 sm:py-16">
        <PublicImpactBanner initialStats={initialStats} />

        <section aria-labelledby="home-how-heading" className="space-y-8">
          <div className="text-center">
            <h2 id="home-how-heading" className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {home.howHeading}
            </h2>
            <p className="mt-2 text-slate-600">{home.howSubtitle}</p>
          </div>
          <ol className="grid gap-4 md:grid-cols-3">
            {home.steps.map((step, index) => (
              <li key={step.title} className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-700 text-lg font-bold text-white"
                >
                  {formatNumber(index + 1, locale)}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-700">{step.body}</p>
              </li>
            ))}
          </ol>
          <p className="text-center">
            <Link
              href={ROUTES.PUBLIC.HOW_IT_WORKS}
              className="inline-flex items-center gap-1 rounded font-semibold text-emerald-800 underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
            >
              {home.howLink}
              <ArrowRight aria-hidden="true" className="h-4 w-4" />
            </Link>
          </p>
        </section>

        <section aria-labelledby="home-trust-heading" className="space-y-8">
          <h2 id="home-trust-heading" className="text-center text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {home.trustHeading}
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {home.trustBadges.map((badge, index) => {
              const Icon = TRUST_ICONS[index] ?? ShieldCheck;
              return (
                <li key={badge.title} className="rounded-xl border border-emerald-100 bg-emerald-50/60 p-5">
                  <Icon aria-hidden="true" className="h-7 w-7 text-emerald-700" />
                  <h3 className="mt-3 font-semibold text-slate-900">{badge.title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-slate-700">{badge.body}</p>
                </li>
              );
            })}
          </ul>
        </section>

        <section
          aria-labelledby="home-cta-heading"
          className="rounded-2xl bg-slate-900 px-6 py-10 text-center text-white sm:px-10"
        >
          <h2 id="home-cta-heading" className="text-2xl font-bold tracking-tight sm:text-3xl">
            {home.ctaHeading}
          </h2>
          <p className="mt-2 text-slate-200">{home.ctaBody}</p>
          <RegisterCtas className="mt-6 flex flex-col justify-center gap-3 sm:flex-row" />
          <p className="mt-6">
            <Link
              href={ROUTES.PUBLIC.FOOD_SAFETY}
              className="rounded text-sm font-medium text-emerald-200 underline underline-offset-4 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {home.ctaSecondary}
            </Link>
          </p>
        </section>
      </div>
    </>
  );
}

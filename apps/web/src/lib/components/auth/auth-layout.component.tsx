'use client';

import { ArrowLeft, CheckCircle2, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { BrandMark } from '@/lib/components/shell/brand-mark.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { interpolate } from '@/lib/utils/i18n.utils';
import { formatNumber } from '@/lib/utils/number.utils';

/** Trust points shown on the panel, picked from the home page's trust badges. */
const PANEL_POINTS = [
  { badge: 0, icon: ShieldCheck },
  { badge: 2, icon: Lock },
  { badge: 3, icon: KeyRound },
] as const;

const SAMPLE_CODE = [4, 8, 2, 9];

/** Dark, animated brand side of the split auth screen (large screens only). */
function AuthBrandPanel() {
  const home = useUiStore((s) => s.dictionary.home);
  const locale = useUiStore((s) => s.locale);

  return (
    <aside className="relative isolate hidden overflow-hidden bg-emerald-950 text-white lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <div aria-hidden="true" className="bg-grid-light absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top_left,black,transparent_75%)]" />
      <div aria-hidden="true" className="animate-aurora absolute -left-24 -top-24 -z-10 h-96 w-96 rounded-full bg-emerald-500/35 blur-3xl" />
      <div
        aria-hidden="true"
        className="animate-aurora absolute -bottom-32 -right-24 -z-10 h-[28rem] w-[28rem] rounded-full bg-lime-400/15 blur-3xl [animation-delay:-8s]"
      />
      <div
        aria-hidden="true"
        className="animate-aurora absolute left-1/3 top-1/2 -z-10 h-72 w-72 rounded-full bg-teal-400/15 blur-3xl [animation-delay:-4s]"
      />

      <BrandMark variant="light" />

      <div className="max-w-md">
        <p className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-1 text-xs font-semibold text-emerald-200">
          <span aria-hidden="true" className="relative flex h-2 w-2">
            <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-300" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
          </span>
          {home.heroEyebrow}
        </p>
        <p className="mt-6 font-display text-3xl font-bold leading-tight tracking-tight xl:text-4xl">{home.heroTitle}</p>

        <ul className="mt-10 space-y-5">
          {PANEL_POINTS.map(({ badge, icon: Icon }) => {
            const point = home.trustBadges[badge];
            if (!point) return null;
            return (
              <li key={point.title} className="flex gap-4">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-emerald-200 ring-1 ring-inset ring-white/10"
                >
                  <Icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold text-white">{point.title}</p>
                  <p className="mt-0.5 text-sm leading-relaxed text-emerald-100/65">{point.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* Decorative handover card */}
      <div aria-hidden="true" className="animate-float w-fit">
        <div className="flex items-center gap-5 rounded-2xl border border-white/10 bg-white/[0.06] p-4 pr-6 shadow-2xl shadow-black/20 backdrop-blur-md">
          <div className="flex gap-1.5">
            {SAMPLE_CODE.map((digit, index) => (
              <span
                key={index}
                className="flex h-10 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/10 font-display text-lg font-bold"
              >
                {formatNumber(digit, locale)}
              </span>
            ))}
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-200">
              <CheckCircle2 className="h-4 w-4" />
              {home.heroVisual.handoverDone}
            </p>
            <p className="mt-0.5 text-xs text-emerald-100/60">{interpolate(home.heroVisual.mealsCounted, { meals: 25 }, locale)}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}

/**
 * Split-screen shell for sign-in, registration, OTP and password reset: brand panel on the
 * left (large screens), the form centred on the right.
 */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-white lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <AuthBrandPanel />

      <div className="relative isolate flex min-h-screen flex-col overflow-hidden">
        <div aria-hidden="true" className="bg-grid absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_60%_50%_at_100%_0%,black,transparent)]" />
        <div aria-hidden="true" className="animate-aurora absolute -right-32 -top-32 -z-10 h-80 w-80 rounded-full bg-emerald-200/40 blur-3xl" />

        <header className="flex items-center justify-between gap-4 px-5 py-5 sm:px-10">
          <span className="lg:invisible">
            <BrandMark />
          </span>
          <Link
            href={ROUTES.HOME}
            className="group inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" />
            Back to home
          </Link>
        </header>

        <main id="main-content" tabIndex={-1} className="flex flex-1 items-center justify-center px-5 pb-16 pt-4 focus:outline-none sm:px-10">
          <div className="w-full max-w-md">{children}</div>
        </main>
      </div>
    </div>
  );
}

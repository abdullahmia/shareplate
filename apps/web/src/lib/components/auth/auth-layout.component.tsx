'use client';

import { ArrowLeft, CheckCircle2, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { BrandMark } from '@/lib/components/shell/brand-mark.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { cn } from '@/lib/utils/cn.utils';
import { interpolate } from '@/lib/utils/i18n.utils';
import { formatNumber } from '@/lib/utils/number.utils';

/** Trust points shown on the panel, picked from the home page's trust badges. */
const PANEL_POINTS = [
  { badge: 0, icon: ShieldCheck },
  { badge: 2, icon: Lock },
  { badge: 3, icon: KeyRound },
] as const;

const SAMPLE_CODE = [4, 8, 2, 9];

/** Dark brand side of the split auth screen (large screens only). */
function AuthBrandPanel() {
  const home = useUiStore((s) => s.dictionary.home);
  const locale = useUiStore((s) => s.locale);

  return (
    <aside className="hidden bg-night text-night-ink lg:sticky lg:top-0 lg:flex lg:h-screen lg:flex-col lg:justify-between lg:p-12 xl:p-16">
      <BrandMark variant="light" />

      <div className="max-w-md">
        <p
          className={cn(
            'font-display text-3xl font-medium xl:text-4xl',
            locale === 'bn' ? 'leading-[1.35]' : 'leading-[1.15] tracking-[-0.02em]',
          )}
        >
          {home.heroTitle}
        </p>

        <ul className="mt-10 space-y-6">
          {PANEL_POINTS.map(({ badge, icon: Icon }) => {
            const point = home.trustBadges[badge];
            if (!point) return null;
            return (
              <li key={point.title} className="grid grid-cols-[18px_minmax(0,1fr)] gap-x-4">
                <Icon aria-hidden="true" strokeWidth={1.5} className="mt-0.5 h-[18px] w-[18px] text-night-ink-3" />
                <div>
                  <p className="text-[15px] font-medium text-night-ink">{point.title}</p>
                  <p className="mt-1 text-sm leading-6 text-night-ink-2">{point.body}</p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      {/* The handover stub from the home page, as it looks once a pickup is confirmed */}
      <div aria-hidden="true" className="w-fit rounded-xl border border-night-ink/10 bg-night-raised p-4 pr-6">
        <div className="flex items-center gap-5">
          <div className="flex gap-2">
            {SAMPLE_CODE.map((digit, index) => (
              <span
                key={index}
                className="flex h-10 w-9 items-center justify-center rounded-md border border-night-ink/12 bg-night font-mono text-lg font-medium tabular-nums text-night-ink shadow-[inset_0_-2px_0_rgb(239_233_222/0.06)]"
              >
                {formatNumber(digit, locale)}
              </span>
            ))}
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-300">
              <CheckCircle2 strokeWidth={1.5} className="h-4 w-4" />
              {home.heroVisual.handoverDone}
            </p>
            <p className="mt-1 font-mono text-xs tabular-nums text-night-ink-3">
              {interpolate(home.heroVisual.mealsCounted, { meals: 25 }, locale)}
            </p>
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

      <div className="flex min-h-screen flex-col">
        <header className="flex h-16 items-center justify-between gap-4 px-5 sm:px-10">
          <span className="lg:invisible">
            <BrandMark />
          </span>
          <Link
            href={ROUTES.HOME}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-stone-600 transition-colors duration-150 ease-calm hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <ArrowLeft aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            Back to home
          </Link>
        </header>

        <main id="main-content" tabIndex={-1} className="flex flex-1 items-center justify-center px-5 pb-16 pt-6 focus:outline-none sm:px-10">
          <div className="w-full max-w-md animate-rise-in">{children}</div>
        </main>
      </div>
    </div>
  );
}

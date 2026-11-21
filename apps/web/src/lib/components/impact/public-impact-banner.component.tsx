'use client';

import * as React from 'react';
import { useGetPublicImpact } from '@/lib/services/impact/use-impact.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { PublicImpactStats } from '@/lib/types/impact.types';
import { formatNumber } from '@/lib/utils/number.utils';

export interface PublicImpactBannerProps {
  /** Totals the server rendered the page with (ISR), shown until fresher ones arrive. */
  initialStats?: PublicImpactStats | null;
}

/**
 * Live platform totals on the home page (FR-52): meals shared, kilograms saved, completed
 * handovers and verified partner NGOs. Values fall back to "–" while loading or on error.
 */
export function PublicImpactBanner({ initialStats }: PublicImpactBannerProps) {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const { data } = useGetPublicImpact(initialStats);
  const { home } = dictionary;
  const headingId = React.useId();

  const stats = [
    { label: home.statsMeals, value: data && formatNumber(data.totalMealsShared, locale) },
    { label: home.statsKg, value: data && formatNumber(data.totalKgSaved, locale), unit: home.kgUnit },
    { label: home.statsHandovers, value: data && formatNumber(data.totalHandovers, locale) },
    { label: home.statsOrgs, value: data && formatNumber(data.activeRecipientOrgs, locale) },
  ];

  return (
    <section aria-labelledby={headingId} className="space-y-6">
      <div className="text-center">
        <h2 id={headingId} className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {home.statsHeading}
        </h2>
        <p className="mx-auto mt-2 max-w-2xl text-sm text-slate-600 sm:text-base">{home.statsSubtitle}</p>
      </div>
      <dl className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
            <dt className="text-sm font-medium text-slate-600">{stat.label}</dt>
            <dd className="order-first text-2xl font-bold tabular-nums text-emerald-800 sm:text-3xl" aria-busy={!data}>
              {stat.value ?? (
                <>
                  <span aria-hidden="true">–</span>
                  <span className="sr-only">{home.statsLoading}</span>
                </>
              )}
              {stat.value && stat.unit ? (
                <span className="ml-1 text-base font-medium text-slate-600">{stat.unit}</span>
              ) : null}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

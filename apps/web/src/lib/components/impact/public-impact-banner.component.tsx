'use client';

import * as React from 'react';
import { useGetPublicImpact } from '@/lib/services/impact/use-impact.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { formatNumber } from '@/lib/utils/number.utils';

/**
 * Live platform totals on the home page (FR-52): meals shared, kilograms saved, completed
 * handovers and verified partner NGOs. Values fall back to "–" while loading or on error.
 */
export function PublicImpactBanner() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const { data } = useGetPublicImpact();

  const stats = [
    { label: dictionary.home.statsMeals, value: data && formatNumber(data.totalMealsShared, locale) },
    { label: dictionary.home.statsKg, value: data && formatNumber(data.totalKgSaved, locale), unit: 'kg' },
    { label: dictionary.home.statsHandovers, value: data && formatNumber(data.totalHandovers, locale) },
    { label: dictionary.home.statsOrgs, value: data && formatNumber(data.activeRecipientOrgs, locale) },
  ];

  return (
    <section aria-label="Platform impact statistics" className="mt-14 grid grid-cols-2 gap-4 lg:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.label} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-sm font-medium text-slate-600">{stat.label}</p>
          <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl" aria-busy={!data}>
            {stat.value ?? '–'}
            {stat.value && stat.unit ? <span className="ml-1 text-base font-medium text-slate-500">{stat.unit}</span> : null}
          </p>
        </div>
      ))}
    </section>
  );
}

'use client';

import * as React from 'react';
import { useCountUp } from '@/lib/hooks/use-count-up.hook';
import { useInView, usePrefersReducedMotion } from '@/lib/hooks/use-in-view.hook';
import { useGetPublicImpact } from '@/lib/services/impact/use-impact.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { PublicImpactStats } from '@/lib/types/impact.types';
import { cn } from '@/lib/utils/cn.utils';
import { formatNumber } from '@/lib/utils/number.utils';

export interface PublicImpactBannerProps {
  /** Totals the server rendered the page with (ISR), shown until fresher ones arrive. */
  initialStats?: PublicImpactStats | null;
}

interface StatProps {
  label: string;
  value: number | undefined;
  unit?: string;
  /** The one figure that carries the accent. */
  lead?: boolean;
  loadingLabel: string;
  start: boolean;
  animate: boolean;
}

function Stat({ label, value, unit, lead, loadingLabel, start, animate }: StatProps) {
  const locale = useUiStore((s) => s.locale);
  const shown = useCountUp(value, { start, animate });

  return (
    <div className="flex flex-col gap-2">
      <dt className="text-sm text-night-ink-2">{label}</dt>
      <dd
        className={cn(
          'order-first font-display text-4xl font-medium tabular-nums tracking-[-0.02em] sm:text-5xl',
          lead ? 'text-emerald-300' : 'text-night-ink',
        )}
        aria-busy={value === undefined}
      >
        {shown !== undefined ? (
          <>
            {formatNumber(shown, locale)}
            {unit ? <span className="ml-1.5 text-lg font-normal tracking-normal text-night-ink-2">{unit}</span> : null}
          </>
        ) : (
          <>
            <span aria-hidden="true">–</span>
            <span className="sr-only">{loadingLabel}</span>
          </>
        )}
      </dd>
    </div>
  );
}

/**
 * Live platform totals on the home page (FR-52): meals shared, kilograms saved, completed
 * handovers and verified partner NGOs. Numbers count up when the panel scrolls into view, and
 * fall back to "–" while loading or on error.
 */
export function PublicImpactBanner({ initialStats }: PublicImpactBannerProps) {
  const dictionary = useUiStore((s) => s.dictionary);
  const { data } = useGetPublicImpact(initialStats);
  const { home } = dictionary;
  const headingId = React.useId();
  const { ref, inView } = useInView<HTMLElement>({ threshold: 0.3 });
  const reducedMotion = usePrefersReducedMotion();
  const animate = !reducedMotion && typeof IntersectionObserver !== 'undefined';

  const stats = [
    { label: home.statsMeals, value: data?.totalMealsShared, lead: true },
    { label: home.statsKg, value: data?.totalKgSaved, unit: home.kgUnit },
    { label: home.statsHandovers, value: data?.totalHandovers },
    { label: home.statsOrgs, value: data?.activeRecipientOrgs },
  ];

  return (
    <section ref={ref} aria-labelledby={headingId} className="rounded-[20px] bg-night px-6 py-12 sm:px-10 sm:py-16">
      <div className="max-w-xl">
        <h2 id={headingId} className="font-display text-3xl font-medium text-night-ink sm:text-4xl sm:tracking-[-0.02em]">
          {home.statsHeading}
        </h2>
        <p className="mt-4 text-base leading-7 text-night-ink-2">{home.statsSubtitle}</p>
      </div>

      <dl className="mt-12 grid grid-cols-1 gap-x-6 gap-y-10 border-t border-night-ink/10 pt-10 min-[420px]:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Stat
            key={stat.label}
            label={stat.label}
            value={stat.value}
            unit={stat.unit}
            lead={stat.lead}
            loadingLabel={home.statsLoading}
            start={inView}
            animate={animate}
          />
        ))}
      </dl>
    </section>
  );
}

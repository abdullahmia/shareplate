'use client';

import { BadgeCheck, Handshake, Leaf, type LucideIcon, UtensilsCrossed } from 'lucide-react';
import * as React from 'react';
import { useCountUp } from '@/lib/hooks/use-count-up.hook';
import { useInView, usePrefersReducedMotion } from '@/lib/hooks/use-in-view.hook';
import { useGetPublicImpact } from '@/lib/services/impact/use-impact.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { PublicImpactStats } from '@/lib/types/impact.types';
import { formatNumber } from '@/lib/utils/number.utils';

export interface PublicImpactBannerProps {
  /** Totals the server rendered the page with (ISR), shown until fresher ones arrive. */
  initialStats?: PublicImpactStats | null;
}

interface StatProps {
  label: string;
  value: number | undefined;
  unit?: string;
  icon: LucideIcon;
  loadingLabel: string;
  start: boolean;
  animate: boolean;
}

function Stat({ label, value, unit, icon: Icon, loadingLabel, start, animate }: StatProps) {
  const locale = useUiStore((s) => s.locale);
  const shown = useCountUp(value, { start, animate });

  return (
    <div className="relative flex flex-col gap-2 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] p-5 pt-20 backdrop-blur-sm transition duration-300 before:absolute before:-right-10 before:-top-10 before:h-28 before:w-28 before:rounded-full before:bg-emerald-400/10 before:blur-2xl before:transition before:duration-500 hover:-translate-y-1 hover:border-emerald-300/30 hover:bg-white/[0.07] hover:before:bg-emerald-400/25 sm:p-6 sm:pt-20">
      <dt className="text-sm font-medium text-emerald-100/70">
        <span
          aria-hidden="true"
          className="absolute left-5 top-5 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400/25 to-lime-300/10 text-emerald-200 ring-1 ring-inset ring-white/10 sm:left-6 sm:top-6"
        >
          <Icon className="h-5 w-5" />
        </span>
        {label}
      </dt>
      <dd
        className="order-first font-display text-3xl font-bold tabular-nums tracking-tight text-white sm:text-4xl"
        aria-busy={value === undefined}
      >
        {shown !== undefined ? (
          <>
            {formatNumber(shown, locale)}
            {unit ? <span className="ml-1.5 text-lg font-medium text-emerald-200/70">{unit}</span> : null}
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
    { label: home.statsMeals, value: data?.totalMealsShared, icon: UtensilsCrossed },
    { label: home.statsKg, value: data?.totalKgSaved, unit: home.kgUnit, icon: Leaf },
    { label: home.statsHandovers, value: data?.totalHandovers, icon: Handshake },
    { label: home.statsOrgs, value: data?.activeRecipientOrgs, icon: BadgeCheck },
  ];

  return (
    <section
      ref={ref}
      aria-labelledby={headingId}
      className="relative isolate overflow-hidden rounded-[2rem] bg-emerald-950 px-5 py-12 sm:px-10 sm:py-16"
    >
      <div aria-hidden="true" className="bg-grid-light absolute inset-0 -z-10 [mask-image:radial-gradient(ellipse_at_top,black,transparent_70%)]" />
      <div
        aria-hidden="true"
        className="animate-aurora absolute -left-24 -top-24 -z-10 h-80 w-80 rounded-full bg-emerald-500/30 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="animate-aurora absolute -bottom-32 -right-16 -z-10 h-96 w-96 rounded-full bg-lime-400/15 blur-3xl [animation-delay:-6s]"
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <p className="inline-flex items-center gap-2 rounded-full border border-emerald-300/20 bg-emerald-400/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-emerald-200">
            <span aria-hidden="true" className="relative flex h-2 w-2">
              <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-300" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
            </span>
            {home.statsLive}
            <span aria-hidden="true" className="text-emerald-300/50">
              ·
            </span>
            {home.statsEyebrow}
          </p>
          <h2 id={headingId} className="mt-4 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
            {home.statsHeading}
          </h2>
          <p className="mt-3 text-sm text-emerald-100/70 sm:text-base">{home.statsSubtitle}</p>
        </div>
      </div>

      <dl className="mt-10 grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {stats.map((stat) => (
          <Stat
            key={stat.label}
            label={stat.label}
            value={stat.value}
            unit={stat.unit}
            icon={stat.icon}
            loadingLabel={home.statsLoading}
            start={inView}
            animate={animate}
          />
        ))}
      </dl>
    </section>
  );
}

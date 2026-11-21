'use client';

import type { SupportedLocale } from '@shareplate/common';
import * as React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/lib/ui/table.ui';
import { cn } from '@/lib/utils/cn.utils';
import { formatCompactNumber, formatMonth, formatNumber } from '@/lib/utils/number.utils';
import type { MonthlyImpact } from '@/lib/types/impact.types';

const PLOT_HEIGHT = 192;
const TICK_COUNT = 4;

/** A clean axis maximum and step (1, 2, 2.5 or 5 × 10ⁿ) covering `max` in `TICK_COUNT` steps. */
export function niceScale(max: number): { top: number; step: number } {
  if (max <= 0) return { top: TICK_COUNT, step: 1 };
  const rough = max / TICK_COUNT;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  return { top: step * TICK_COUNT, step };
}

/** The month ("Nov") or the year ("2026") of a `YYYY-MM` month in the active language. */
function shortMonth(month: string, locale: SupportedLocale, part: 'month' | 'year' = 'month') {
  const [year, index] = month.split('-').map(Number);
  const options: Intl.DateTimeFormatOptions =
    part === 'month' ? { month: 'short', timeZone: 'UTC' } : { year: 'numeric', timeZone: 'UTC' };
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', options).format(
    new Date(Date.UTC(year ?? 1970, (index ?? 1) - 1, 15)),
  );
}

export interface MonthlyImpactChartProps {
  data: MonthlyImpact[];
  locale: SupportedLocale;
  /** "shared" for Donors, "received" for Recipients. */
  verb: 'shared' | 'received';
}

/**
 * Meals per month as columns (FR-49): one series, so no legend; the peak month is labelled
 * on its cap, every month has a hover/focus tooltip, and a table view carries all values.
 */
export function MonthlyImpactChart({ data, locale, verb }: MonthlyImpactChartProps) {
  const [active, setActive] = React.useState<number | null>(null);
  const [showTable, setShowTable] = React.useState(false);
  const max = Math.max(0, ...data.map((d) => d.meals));
  const { top, step } = niceScale(max);
  const peakIndex = max > 0 ? data.findIndex((d) => d.meals === max) : -1;
  // Keep month labels legible on narrow screens when the range is long
  const labelEvery = data.length > 12 ? Math.ceil(data.length / 12) : 1;
  const title = `Meals ${verb} per month`;

  const describe = (d: MonthlyImpact) =>
    `${formatMonth(d.month, locale, 'long')}: ${formatNumber(d.meals, locale, 2)} meals, ` +
    `${formatNumber(d.kg, locale, 2)} kg, ${formatNumber(d.handovers, locale)} handover${d.handovers === 1 ? '' : 's'}`;

  return (
    <section aria-labelledby="monthly-impact-title" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 id="monthly-impact-title" className="text-base font-semibold text-slate-900">
          {title}
        </h2>
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="text-sm font-medium text-emerald-700 hover:underline"
          aria-pressed={showTable}
        >
          {showTable ? 'Show chart' : 'Show as table'}
        </button>
      </div>

      {showTable ? (
        <Table aria-label={title}>
          <TableHeader>
            <TableRow>
              <TableHead>Month</TableHead>
              <TableHead className="text-right">Meals</TableHead>
              <TableHead className="text-right">Food (kg)</TableHead>
              <TableHead className="text-right">Handovers</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((d) => (
              <TableRow key={d.month}>
                <TableCell>{formatMonth(d.month, locale, 'long')}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(d.meals, locale, 2)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(d.kg, locale, 2)}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNumber(d.handovers, locale)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <div className="flex gap-2">
          {/* Y axis */}
          <div className="relative w-9 shrink-0 text-right text-xs text-slate-500" style={{ height: PLOT_HEIGHT }} aria-hidden>
            {Array.from({ length: TICK_COUNT + 1 }, (_, i) => (
              <span key={i} className="absolute right-0 -translate-y-1/2 tabular-nums" style={{ top: PLOT_HEIGHT - (i / TICK_COUNT) * PLOT_HEIGHT }}>
                {formatCompactNumber(i * step, locale)}
              </span>
            ))}
          </div>

          <div className="min-w-0 flex-1">
            <div className="relative" style={{ height: PLOT_HEIGHT }}>
              {/* Hairline grid, the baseline one step darker */}
              {Array.from({ length: TICK_COUNT + 1 }, (_, i) => (
                <div
                  key={i}
                  aria-hidden
                  className={cn('absolute inset-x-0 h-px', i === 0 ? 'bg-slate-300' : 'bg-slate-100')}
                  style={{ top: PLOT_HEIGHT - (i / TICK_COUNT) * PLOT_HEIGHT }}
                />
              ))}

              <div role="list" aria-label={title} className="absolute inset-0 flex items-end">
                {data.map((d, index) => {
                  const height = top > 0 ? (d.meals / top) * PLOT_HEIGHT : 0;
                  const isActive = active === index;
                  return (
                    <div key={d.month} role="listitem" className="relative flex h-full flex-1 justify-center">
                      {/* The whole column slot is the hit target, not just the bar */}
                      <button
                        type="button"
                        aria-label={describe(d)}
                        onMouseEnter={() => setActive(index)}
                        onMouseLeave={() => setActive(null)}
                        onFocus={() => setActive(index)}
                        onBlur={() => setActive(null)}
                        className="flex h-full w-full items-end justify-center rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
                      >
                        <span
                          className={cn(
                            'block w-full max-w-6 rounded-t-[4px] transition-colors',
                            isActive ? 'bg-emerald-700' : 'bg-emerald-600',
                          )}
                          style={{ height: Math.max(height, 0) }}
                        />
                      </button>

                      {index === peakIndex && !isActive && (
                        <span
                          aria-hidden
                          className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-xs font-medium tabular-nums text-slate-700"
                          style={{ bottom: height + 4 }}
                        >
                          {formatCompactNumber(d.meals, locale)}
                        </span>
                      )}

                      {isActive && (
                        <div
                          role="tooltip"
                          className={cn(
                            'pointer-events-none absolute z-10 w-max max-w-44 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-lg',
                            index < data.length / 2 ? 'left-0' : 'right-0',
                          )}
                          style={{ bottom: Math.min(height + 8, PLOT_HEIGHT - 8) }}
                        >
                          <p className="font-semibold text-slate-900">{formatMonth(d.month, locale, 'long')}</p>
                          <p className="mt-1 flex items-center gap-1.5 text-slate-700">
                            <span aria-hidden className="h-2 w-2 rounded-sm bg-emerald-600" />
                            {formatNumber(d.meals, locale, 2)} meals
                          </p>
                          <p className="text-slate-500">
                            {formatNumber(d.kg, locale, 2)} kg · {formatNumber(d.handovers, locale)} handover
                            {d.handovers === 1 ? '' : 's'}
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* X axis */}
            <div className="mt-2 flex text-[11px] text-slate-500" aria-hidden>
              {data.map((d, index) => {
                const showLabel = index % labelEvery === 0;
                const showYear = showLabel && (index === 0 || d.month.endsWith('-01'));
                return (
                  <span key={d.month} className="flex-1 truncate text-center leading-tight">
                    {showLabel ? shortMonth(d.month, locale) : ''}
                    {showYear ? (
                      <span className="block text-slate-400">{shortMonth(d.month, locale, 'year')}</span>
                    ) : null}
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      )}
      {max === 0 && !showTable && (
        <p className="mt-3 text-center text-sm text-slate-500">No completed handovers in this period yet.</p>
      )}
    </section>
  );
}

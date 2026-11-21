'use client';

import * as React from 'react';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/lib/ui/table.ui';
import { cn } from '@/lib/utils/cn.utils';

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

export interface ColumnChartPoint {
  key: string;
  value: number;
  /** Under the column, e.g. "Nov"; empty to skip a crowded label. */
  axisLabel: string;
  /** A second axis line, e.g. the year where it changes. */
  axisSubLabel?: string;
  /** Read by screen readers for the column, e.g. "November 2026: 49 meals, 18 kg". */
  ariaLabel: string;
  /** Tooltip: a heading, the value line (with the series swatch), then detail lines. */
  tooltipTitle: string;
  tooltipValue: string;
  tooltipDetails?: string[];
  /** The point's row in the table view; the first cell is the label. */
  tableCells: string[];
}

export interface ColumnChartProps {
  title: string;
  titleId: string;
  points: ColumnChartPoint[];
  tableHeaders: string[];
  formatAxis: (value: number) => string;
  emptyMessage: string;
  /** Controls beside the title, e.g. a metric switcher. */
  actions?: React.ReactNode;
}

/**
 * One series as columns: no legend (the title names it), the peak labelled on its cap,
 * a hover/focus tooltip per column with the whole slot as hit target, and a table view
 * carrying every value.
 */
export function ColumnChart({ title, titleId, points, tableHeaders, formatAxis, emptyMessage, actions }: ColumnChartProps) {
  const [active, setActive] = React.useState<number | null>(null);
  const [showTable, setShowTable] = React.useState(false);
  const max = Math.max(0, ...points.map((p) => p.value));
  const { top, step } = niceScale(max);
  const peakIndex = max > 0 ? points.findIndex((p) => p.value === max) : -1;

  return (
    <section aria-labelledby={titleId} className="rounded-xl border border-stone-200 bg-white p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 id={titleId} className="text-base font-medium text-stone-900">
          {title}
        </h2>
        <div className="flex flex-wrap items-center gap-3">
          {actions}
          <button
            type="button"
            onClick={() => setShowTable((v) => !v)}
            className="text-sm font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900"
            aria-pressed={showTable}
          >
            {showTable ? 'Show chart' : 'Show as table'}
          </button>
        </div>
      </div>

      {showTable ? (
        <div className="max-h-96 overflow-y-auto">
          <Table aria-label={title}>
            <TableHeader>
              <TableRow>
                {tableHeaders.map((header, index) => (
                  <TableHead key={header} className={index > 0 ? 'text-right' : undefined}>
                    {header}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {points.map((point) => (
                <TableRow key={point.key}>
                  {point.tableCells.map((cell, index) => (
                    <TableCell key={index} className={index > 0 ? 'text-right tabular-nums' : undefined}>
                      {cell}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : (
        <div className="flex gap-2">
          {/* Y axis */}
          <div className="relative w-9 shrink-0 text-right text-xs text-stone-500" style={{ height: PLOT_HEIGHT }} aria-hidden>
            {Array.from({ length: TICK_COUNT + 1 }, (_, i) => (
              <span key={i} className="absolute right-0 -translate-y-1/2 tabular-nums" style={{ top: PLOT_HEIGHT - (i / TICK_COUNT) * PLOT_HEIGHT }}>
                {formatAxis(i * step)}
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
                  className={cn('absolute inset-x-0 h-px', i === 0 ? 'bg-stone-300' : 'bg-stone-100')}
                  style={{ top: PLOT_HEIGHT - (i / TICK_COUNT) * PLOT_HEIGHT }}
                />
              ))}

              <div role="list" aria-label={title} className="absolute inset-0 flex items-end">
                {points.map((point, index) => {
                  const height = top > 0 ? (point.value / top) * PLOT_HEIGHT : 0;
                  const isActive = active === index;
                  return (
                    <div key={point.key} role="listitem" className="relative flex h-full min-w-0 flex-1 justify-center">
                      {/* The whole column slot is the hit target, not just the bar */}
                      <button
                        type="button"
                        aria-label={point.ariaLabel}
                        onMouseEnter={() => setActive(index)}
                        onMouseLeave={() => setActive(null)}
                        onFocus={() => setActive(index)}
                        onBlur={() => setActive(null)}
                        className="flex h-full w-full items-end justify-center rounded-sm px-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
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
                          className="pointer-events-none absolute left-1/2 -translate-x-1/2 text-xs font-medium tabular-nums text-stone-700"
                          style={{ bottom: height + 4 }}
                        >
                          {formatAxis(point.value)}
                        </span>
                      )}

                      {isActive && (
                        <div
                          role="tooltip"
                          className={cn(
                            'pointer-events-none absolute z-10 w-max max-w-48 rounded-lg border border-stone-200 bg-white px-3 py-2 text-xs shadow-lg',
                            index < points.length / 2 ? 'left-0' : 'right-0',
                          )}
                          style={{ bottom: Math.min(height + 8, PLOT_HEIGHT - 8) }}
                        >
                          <p className="font-medium text-stone-900">{point.tooltipTitle}</p>
                          <p className="mt-1 flex items-center gap-1.5 text-stone-700">
                            <span aria-hidden className="h-2 w-2 rounded-sm bg-emerald-600" />
                            {point.tooltipValue}
                          </p>
                          {point.tooltipDetails?.map((line) => (
                            <p key={line} className="text-stone-500">
                              {line}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* X axis: labels are centred under their column and may be wider than it, so
                callers thin them out (every nth point) on long series */}
            <div className="mt-2 flex text-[11px] text-stone-500" aria-hidden>
              {points.map((point) => (
                <span key={point.key} className="relative h-7 min-w-0 flex-1 leading-tight">
                  {point.axisLabel ? (
                    <span className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap text-center">
                      {point.axisLabel}
                      {point.axisSubLabel ? <span className="block text-stone-400">{point.axisSubLabel}</span> : null}
                    </span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
      {max === 0 && !showTable && <p className="mt-3 text-center text-sm text-stone-500">{emptyMessage}</p>}
    </section>
  );
}

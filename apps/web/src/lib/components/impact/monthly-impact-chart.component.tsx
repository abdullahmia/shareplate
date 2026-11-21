'use client';

import type { SupportedLocale } from '@shareplate/common';
import * as React from 'react';
import { ColumnChart, type ColumnChartPoint } from '@/lib/components/common/column-chart.component';
import { formatCompactNumber, formatMonth, formatNumber } from '@/lib/utils/number.utils';
import type { MonthlyImpact } from '@/lib/types/impact.types';

export { niceScale } from '@/lib/components/common/column-chart.component';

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

/** Meals per month as columns (FR-49), with the kilograms and handovers in each tooltip. */
export function MonthlyImpactChart({ data, locale, verb }: MonthlyImpactChartProps) {
  // Keep month labels legible on narrow screens when the range is long
  const labelEvery = data.length > 12 ? Math.ceil(data.length / 12) : 1;
  const handovers = (count: number) =>
    `${formatNumber(count, locale)} handover${count === 1 ? '' : 's'}`;

  const points: ColumnChartPoint[] = data.map((d, index) => {
    const showLabel = index % labelEvery === 0;
    const month = formatMonth(d.month, locale, 'long');
    const meals = `${formatNumber(d.meals, locale, 2)} meals`;
    const kg = `${formatNumber(d.kg, locale, 2)} kg`;
    return {
      key: d.month,
      value: d.meals,
      axisLabel: showLabel ? shortMonth(d.month, locale) : '',
      axisSubLabel:
        showLabel && (index === 0 || d.month.endsWith('-01')) ? shortMonth(d.month, locale, 'year') : undefined,
      ariaLabel: `${month}: ${meals}, ${kg}, ${handovers(d.handovers)}`,
      tooltipTitle: month,
      tooltipValue: meals,
      tooltipDetails: [`${kg} · ${handovers(d.handovers)}`],
      tableCells: [
        month,
        formatNumber(d.meals, locale, 2),
        formatNumber(d.kg, locale, 2),
        formatNumber(d.handovers, locale),
      ],
    };
  });

  return (
    <ColumnChart
      title={`Meals ${verb} per month`}
      titleId="monthly-impact-title"
      points={points}
      tableHeaders={['Month', 'Meals', 'Food (kg)', 'Handovers']}
      formatAxis={(value) => formatCompactNumber(value, locale)}
      emptyMessage="No completed handovers in this period yet."
    />
  );
}

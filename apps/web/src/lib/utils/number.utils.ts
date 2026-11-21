import type { SupportedLocale } from '@shareplate/common';

const intlLocale = (locale: SupportedLocale) => (locale === 'bn' ? 'bn-BD' : 'en-US');

/** A count or estimate with grouping and at most `maxFractionDigits` decimals. */
export function formatNumber(value: number, locale: SupportedLocale = 'en', maxFractionDigits = 0): string {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: maxFractionDigits }).format(value);
}

/** A short axis label: 950, 1.2K, 12K. */
export function formatCompactNumber(value: number, locale: SupportedLocale = 'en'): string {
  return new Intl.NumberFormat(intlLocale(locale), { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

/** "Nov 2026" for a `YYYY-MM` month, independent of the browser's time zone. */
export function formatMonth(month: string, locale: SupportedLocale = 'en', style: 'short' | 'long' = 'short'): string {
  const [year, monthIndex] = month.split('-').map(Number);
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    month: style,
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year ?? 1970, (monthIndex ?? 1) - 1, 15)));
}

import type { SupportedLocale } from '@shareplate/common';

/** `Intl` locale for a supported interface language, with Bangladesh regional formats (NFR-21). */
export const toIntlLocale = (locale: SupportedLocale) => (locale === 'bn' ? 'bn-BD' : 'en-BD');

/** Placeholders such as `{count}` in a dictionary string. */
export const PLACEHOLDER_PATTERN = /\{(\w+)\}/g;

/**
 * Fills `{name}` placeholders in a dictionary string; numbers are formatted for the locale,
 * so "Step {number}" reads "ধাপ ২" in Bangla. Unknown placeholders are left as they are.
 */
export function interpolate(
  template: string,
  values: Record<string, string | number>,
  locale: SupportedLocale = 'en',
): string {
  return template.replace(PLACEHOLDER_PATTERN, (match, key: string) => {
    const value = values[key];
    if (value === undefined) return match;
    return typeof value === 'number' ? new Intl.NumberFormat(toIntlLocale(locale)).format(value) : value;
  });
}

/**
 * A calendar date (`YYYY-MM-DD`), such as a policy's effective date, in the active language.
 * It is the same day everywhere, so it is formatted in UTC rather than the viewer's time zone.
 */
export function formatCalendarDate(isoDate: string, locale: SupportedLocale = 'en'): string {
  return new Intl.DateTimeFormat(toIntlLocale(locale), { dateStyle: 'long', timeZone: 'UTC' }).format(
    new Date(`${isoDate}T00:00:00Z`),
  );
}

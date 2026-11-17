import type { SupportedLocale } from '@shareplate/common';

export function formatLocalDateTime(
  isoDate: string | Date,
  locale: SupportedLocale = 'en',
): string {
  const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  const intlLocale = locale === 'bn' ? 'bn-BD' : 'en-BD';
  return new Intl.DateTimeFormat(intlLocale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

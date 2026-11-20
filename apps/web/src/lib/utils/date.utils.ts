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

/** Value for an `<input type="datetime-local">` in the browser's time zone. */
export function toDateTimeLocalValue(isoDate: string | Date): string {
  const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

/** Converts an `<input type="datetime-local">` value (browser time zone) to ISO 8601. */
export function fromDateTimeLocalValue(value: string): string {
  return new Date(value).toISOString();
}

/** A short "in 3h 20m" / "2h ago" description relative to now. */
export function formatRelativeToNow(isoDate: string | Date, now: Date = new Date()): string {
  const diffMinutes = Math.round((new Date(isoDate).getTime() - now.getTime()) / 60_000);
  const abs = Math.abs(diffMinutes);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  const span = hours > 0 ? `${hours}h${minutes ? ` ${minutes}m` : ''}` : `${minutes}m`;
  return diffMinutes >= 0 ? `in ${span}` : `${span} ago`;
}

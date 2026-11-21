import { IMPACT_TIMEZONE, type SupportedLocale } from '@shareplate/common';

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

/** Today's calendar date in Dhaka (`YYYY-MM-DD`), the platform's reporting time zone. */
export function dhakaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IMPACT_TIMEZONE }).format(now);
}

/** A `YYYY-MM-DD` date moved by whole days. */
export function shiftCalendarDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** "21 Nov 2026" for a `YYYY-MM-DD` calendar date, without time zone shifts. */
export function formatCalendarDate(date: string, locale: SupportedLocale = 'en'): string {
  return new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${date}T00:00:00Z`));
}

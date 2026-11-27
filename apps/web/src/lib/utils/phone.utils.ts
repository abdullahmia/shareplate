import {
  COUNTRY_DIAL_CODES,
  type CountryDialCode,
  DEFAULT_PHONE_COUNTRY,
} from '@/lib/constants/country-codes.constants';

/** E.164 allows at most 15 digits, country code included. */
const MAX_E164_DIGITS = 15;

export interface ParsedPhone {
  country: CountryDialCode;
  /** The number without the country code or a leading trunk `0`, digits only. */
  nationalNumber: string;
}

export function findCountry(iso: string | null | undefined): CountryDialCode {
  return (
    COUNTRY_DIAL_CODES.find((c) => c.iso === iso) ??
    COUNTRY_DIAL_CODES.find((c) => c.iso === DEFAULT_PHONE_COUNTRY)!
  );
}

/** Digits of a national number, without the trunk prefix `0` users often type (e.g. `01711…`). */
export function normalizeNationalNumber(raw: string, country: CountryDialCode): string {
  const digits = raw.replace(/\D/g, '').replace(/^0+/, '');
  return digits.slice(0, MAX_E164_DIGITS - country.dialCode.length);
}

/**
 * Splits a stored number into country and national number. International numbers (`+…`) use
 * the longest matching country code, preferring `preferredIso` when codes are shared (`+1`).
 * Numbers without a `+` are read as national numbers of `preferredIso` or the default country.
 */
export function parsePhone(value: string | null | undefined, preferredIso?: string | null): ParsedPhone {
  const preferred = findCountry(preferredIso);
  const raw = (value ?? '').trim();
  if (!raw.startsWith('+')) {
    return { country: preferred, nationalNumber: normalizeNationalNumber(raw, preferred) };
  }

  const digits = raw.replace(/\D/g, '');
  const matches = COUNTRY_DIAL_CODES.filter((c) => digits.startsWith(c.dialCode));
  if (matches.length === 0) {
    return { country: preferred, nationalNumber: normalizeNationalNumber(digits, preferred) };
  }
  const longest = Math.max(...matches.map((c) => c.dialCode.length));
  const best = matches.filter((c) => c.dialCode.length === longest);
  const country = best.find((c) => c.iso === preferred.iso) ?? best[0]!;
  return {
    country,
    nationalNumber: normalizeNationalNumber(digits.slice(country.dialCode.length), country),
  };
}

/** International format `+<code><number>`, or an empty string when no number was entered. */
export function formatPhone(country: CountryDialCode, nationalNumber: string): string {
  return nationalNumber ? `+${country.dialCode}${nationalNumber}` : '';
}

/** Flag emoji for an ISO 3166-1 alpha-2 code, e.g. `BD` → 🇧🇩. */
export function countryFlag(iso: string): string {
  return String.fromCodePoint(...[...iso.toUpperCase()].map((ch) => 0x1f1e6 + ch.charCodeAt(0) - 65));
}

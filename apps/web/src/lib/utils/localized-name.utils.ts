import type { SupportedLocale } from '@shareplate/common';

/** Picks the name in the active language for bilingual reference data (NFR-16). */
export function localizedName(ref: { nameEn: string; nameBn: string }, locale: SupportedLocale) {
  return locale === 'bn' ? ref.nameBn : ref.nameEn;
}

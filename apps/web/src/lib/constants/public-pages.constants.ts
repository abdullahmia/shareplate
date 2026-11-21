import type { Dictionary } from '@/lib/stores/ui.store';
import { ROUTES } from './routes.constants';

type PublicNavKey = keyof Omit<Dictionary['publicNav'], 'label' | 'openMenu' | 'closeMenu' | 'menuTitle'>;

export interface PublicLink {
  href: string;
  labelKey: PublicNavKey;
}

/** Header navigation of the public pages (FR-58). */
export const PUBLIC_HEADER_LINKS: PublicLink[] = [
  { href: ROUTES.PUBLIC.ABOUT, labelKey: 'about' },
  { href: ROUTES.PUBLIC.HOW_IT_WORKS, labelKey: 'howItWorks' },
  { href: ROUTES.PUBLIC.FOOD_SAFETY, labelKey: 'foodSafety' },
  { href: ROUTES.PUBLIC.FAQ, labelKey: 'faq' },
  { href: ROUTES.PUBLIC.CONTACT, labelKey: 'contact' },
];

/** Footer columns: every FR-58 page is reachable from every public page. */
export const PUBLIC_FOOTER_LINKS = {
  explore: [
    { href: ROUTES.HOME, labelKey: 'home' },
    { href: ROUTES.PUBLIC.ABOUT, labelKey: 'about' },
    { href: ROUTES.PUBLIC.HOW_IT_WORKS, labelKey: 'howItWorks' },
    { href: ROUTES.PUBLIC.FOOD_SAFETY, labelKey: 'foodSafety' },
    { href: ROUTES.PUBLIC.FAQ, labelKey: 'faq' },
  ],
  legal: [
    { href: ROUTES.PUBLIC.TERMS, labelKey: 'terms' },
    { href: ROUTES.PUBLIC.PRIVACY, labelKey: 'privacy' },
  ],
} satisfies Record<string, PublicLink[]>;

/**
 * Published versions of the legal pages. Bump the version and date whenever the text of
 * `terms` or `privacy` in the dictionaries changes in substance (NFR-13: users consent to the
 * version in force when they register).
 */
export const LEGAL_DOCUMENT_VERSIONS = {
  terms: { version: '1.0', effectiveDate: '2026-11-21' },
  privacy: { version: '1.0', effectiveDate: '2026-11-21' },
} as const;

/** Registration links that preselect a role from the home page calls to action. */
export const REGISTER_AS = {
  donor: `${ROUTES.REGISTER}?role=donor`,
  recipient: `${ROUTES.REGISTER}?role=recipient`,
} as const;

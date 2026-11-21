'use client';

import Link from 'next/link';
import * as React from 'react';
import { BrandMark } from '@/lib/components/shell/brand-mark.component';
import { envConfig } from '@/lib/config/env.config';
import { PUBLIC_FOOTER_LINKS, type PublicLink } from '@/lib/constants/public-pages.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { interpolate, toIntlLocale } from '@/lib/utils/i18n.utils';

const linkClass =
  'rounded-sm text-sm text-stone-600 transition-colors duration-150 ease-calm hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700';

/** Footer of every public page: all FR-58 pages, support contact and the food-safety disclaimer. */
export function PublicFooter() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const { footer, publicNav } = dictionary;

  const column = (headingId: string, heading: string, links: PublicLink[]) => (
    <nav aria-labelledby={headingId}>
      <h2 id={headingId} className="text-sm font-medium text-stone-900">
        {heading}
      </h2>
      <ul className="mt-4 space-y-3">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className={linkClass}>
              {publicNav[link.labelKey]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );

  return (
    <footer className="border-t border-stone-900/8 bg-paper">
      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div className="space-y-3">
          <BrandMark />
          <p className="text-sm text-stone-600">{footer.tagline}</p>
        </div>
        {column('footer-explore', footer.exploreHeading, PUBLIC_FOOTER_LINKS.explore)}
        {column('footer-legal', footer.legalHeading, PUBLIC_FOOTER_LINKS.legal)}
        <div>
          <h2 className="text-sm font-medium text-stone-900">{footer.supportHeading}</h2>
          <ul className="mt-4 space-y-3">
            <li>
              <Link href={ROUTES.PUBLIC.CONTACT} className={linkClass}>
                {publicNav.contact}
              </Link>
            </li>
            <li>
              <a href={`mailto:${envConfig.supportEmail}`} className={`${linkClass} break-all`}>
                <span className="sr-only">{footer.emailLabel}: </span>
                {envConfig.supportEmail}
              </a>
            </li>
            <li>
              <Link href={`${ROUTES.PUBLIC.FOOD_SAFETY}#report`} className={linkClass}>
                {footer.reportProblem}
              </Link>
            </li>
          </ul>
        </div>
      </div>
      <div className="border-t border-stone-900/8">
        <div className="mx-auto max-w-6xl space-y-2 px-4 py-6 text-xs leading-5 text-stone-500 sm:px-6">
          <p>{footer.disclaimer}</p>
          <p>
            {interpolate(footer.copyright, {
              year: new Intl.NumberFormat(toIntlLocale(locale), { useGrouping: false }).format(new Date().getFullYear()),
            })}
          </p>
        </div>
      </div>
    </footer>
  );
}

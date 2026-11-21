'use client';

import * as React from 'react';
import { LEGAL_DOCUMENT_VERSIONS } from '@/lib/constants/public-pages.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { formatCalendarDate, interpolate } from '@/lib/utils/i18n.utils';
import { PublicPageIntro } from './public-page-intro.component';

export type LegalDocument = keyof typeof LEGAL_DOCUMENT_VERSIONS;

/**
 * Terms of Use (`/terms`) and Privacy Policy (`/privacy`), with their published version and
 * effective date (FR-58, NFR-13), a table of contents and numbered sections.
 */
export function LegalPage({ document }: { document: LegalDocument }) {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const content = dictionary[document];
  const { version, effectiveDate } = LEGAL_DOCUMENT_VERSIONS[document];
  const sectionId = (index: number) => `${document}-section-${index + 1}`;

  return (
    <div className="mx-auto max-w-3xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <PublicPageIntro title={content.title} lead={content.lead}>
        <p className="text-sm font-medium text-stone-600">
          {interpolate(dictionary.legal.versionLabel, { version, date: formatCalendarDate(effectiveDate, locale) })}
        </p>
      </PublicPageIntro>

      <nav aria-labelledby={`${document}-contents`} className="rounded-xl bg-paper p-6">
        <h2 id={`${document}-contents`} className="text-sm font-medium text-stone-900">
          {dictionary.legal.contentsLabel}
        </h2>
        <ol className="mt-3 grid gap-1.5 text-sm sm:grid-cols-2">
          {content.sections.map((section, index) => (
            <li key={section.heading}>
              <a
                href={`#${sectionId(index)}`}
                className="rounded-sm text-stone-700 underline decoration-stone-900/20 underline-offset-4 transition-colors duration-150 ease-calm hover:text-stone-900 hover:decoration-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
              >
                {section.heading}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <div className="space-y-8">
        {content.sections.map((section, index) => (
          <section key={section.heading} id={sectionId(index)} aria-labelledby={`${sectionId(index)}-heading`} className="scroll-mt-24">
            <h2 id={`${sectionId(index)}-heading`} className="font-display text-xl font-medium text-stone-900">
              {section.heading}
            </h2>
            {section.paragraphs.map((paragraph) => (
              <p key={paragraph} className="mt-3 text-[15px] leading-7 text-stone-700">
                {paragraph}
              </p>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}

'use client';

import { CircleAlert, CircleCheck, CircleX, Thermometer, Tag, Truck } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { FoodSafetyChecklist } from '@/lib/components/food-safety/food-safety-checklist.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { cn } from '@/lib/utils/cn.utils';
import { secondaryCtaClass } from './home-page.component';
import { PublicPageIntro } from './public-page-intro.component';

/** One icon and tone per guideline section, in dictionary order; "Never list" is the warning. */
const SECTION_STYLES = [
  { icon: CircleCheck, tone: 'text-stone-500' },
  { icon: Thermometer, tone: 'text-stone-500' },
  { icon: Tag, tone: 'text-stone-500' },
  { icon: CircleX, tone: 'text-red-700' },
  { icon: Truck, tone: 'text-stone-500' },
];
const PROHIBITED_SECTION_INDEX = 3;

/**
 * Food-Safety Guidelines (`/food-safety`): the checklist donors confirm in the listing wizard
 * (NFR-22), detailed rules, responsibility statement and how to report a problem (FR-58).
 */
export function FoodSafetyPage() {
  const foodSafety = useUiStore((s) => s.dictionary.foodSafety);

  return (
    <div className="mx-auto max-w-4xl space-y-10 px-4 py-10 sm:px-6 sm:py-14">
      <PublicPageIntro title={foodSafety.title} lead={foodSafety.lead} />

      <FoodSafetyChecklist />

      <div className="grid gap-5 md:grid-cols-2">
        {foodSafety.sections.map((section, index) => {
          const style = SECTION_STYLES[index] ?? SECTION_STYLES[0]!;
          const Icon = style.icon;
          const headingId = `food-safety-section-${index}`;
          return (
            <section
              key={section.heading}
              aria-labelledby={headingId}
              className={cn(
                'rounded-xl border bg-white p-6',
                index === PROHIBITED_SECTION_INDEX ? 'border-red-700/20' : 'border-stone-900/8',
                index === foodSafety.sections.length - 1 && foodSafety.sections.length % 2 === 1 && 'md:col-span-2',
              )}
            >
              <h2 id={headingId} className="flex items-center gap-2 text-base font-medium text-stone-900">
                <Icon aria-hidden="true" strokeWidth={1.5} className={cn('h-[18px] w-[18px] shrink-0', style.tone)} />
                {section.heading}
              </h2>
              <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-6 text-stone-700 marker:text-stone-400">
                {section.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>

      <section aria-labelledby="food-safety-responsibility" className="rounded-xl bg-paper p-6">
        <h2 id="food-safety-responsibility" className="text-lg font-medium text-stone-900">
          {foodSafety.responsibilityHeading}
        </h2>
        <p className="mt-2 leading-relaxed text-stone-700">{foodSafety.responsibility}</p>
      </section>

      <section
        id="report"
        aria-labelledby="food-safety-report"
        className="scroll-mt-24 rounded-xl border border-red-700/15 bg-red-50 p-6"
      >
        <h2 id="food-safety-report" className="flex items-center gap-2 text-lg font-medium text-red-900">
          <CircleAlert aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px] shrink-0" />
          {foodSafety.reportHeading}
        </h2>
        <p className="mt-2 leading-relaxed text-red-950">{foodSafety.reportBody}</p>
        <Link href={ROUTES.PUBLIC.CONTACT} className={cn(secondaryCtaClass, 'mt-4')}>
          {foodSafety.reportCta}
        </Link>
      </section>
    </div>
  );
}

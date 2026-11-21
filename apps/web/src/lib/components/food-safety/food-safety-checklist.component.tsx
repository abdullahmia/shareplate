'use client';

import { CircleCheck } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { cn } from '@/lib/utils/cn.utils';

export interface FoodSafetyChecklistProps {
  /**
   * `page`: the checklist on `/food-safety`. `compact`: inside the listing wizard, with a link
   * to the full guidelines and room for the donor's confirmation (NFR-22).
   */
  variant?: 'page' | 'compact';
  /** Content after the rules, e.g. the "I confirm this food is safe" checkbox. */
  children?: React.ReactNode;
  className?: string;
}

/**
 * The food-safety rules every donor confirms before sharing food. One source for the public
 * Food-Safety Guidelines page and Step 2 of the listing wizard, so they never drift apart.
 */
export function FoodSafetyChecklist({ variant = 'page', children, className }: FoodSafetyChecklistProps) {
  const dictionary = useUiStore((s) => s.dictionary);
  const { checklist } = dictionary.foodSafety;
  const titleId = React.useId();
  const compact = variant === 'compact';

  return (
    <section
      aria-labelledby={titleId}
      className={cn(
        'space-y-3 rounded-xl border p-5',
        compact ? 'border-amber-700/15 bg-amber-50' : 'border-transparent bg-paper sm:p-6',
        className,
      )}
    >
      <div>
        <h2 id={titleId} className={cn('font-medium', compact ? 'text-base text-amber-950' : 'font-display text-xl text-stone-900')}>
          {compact ? checklist.title : dictionary.foodSafety.checklistHeading}
        </h2>
        <p className={cn('mt-1', compact ? 'text-xs text-amber-900' : 'text-sm text-stone-700')}>
          {compact ? checklist.intro : dictionary.foodSafety.checklistIntro}
          {compact && (
            <>
              {' '}
              <Link
                href={ROUTES.PUBLIC.FOOD_SAFETY}
                target="_blank"
                className="font-medium underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-700"
              >
                {checklist.readFull}
                <span className="sr-only"> {dictionary.a11y.opensInNewTab}</span>
              </Link>
            </>
          )}
        </p>
      </div>
      <ul className={cn('space-y-2', compact ? 'text-sm text-amber-950' : 'text-base text-stone-800')}>
        {checklist.rules.map((rule) => (
          <li key={rule} className="flex gap-2">
            <CircleCheck
              aria-hidden="true"
              className={cn('mt-0.5 h-4 w-4 shrink-0', compact ? 'text-amber-800' : 'text-stone-500')}
            />
            <span>{rule}</span>
          </li>
        ))}
      </ul>
      {children}
    </section>
  );
}

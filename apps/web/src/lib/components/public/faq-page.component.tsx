'use client';

import { ChevronDown, Search } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ROUTES } from '@/lib/constants/routes.constants';
import { type Dictionary, useUiStore } from '@/lib/stores/ui.store';
import { Input } from '@/lib/ui/input.ui';
import { cn } from '@/lib/utils/cn.utils';
import { interpolate } from '@/lib/utils/i18n.utils';
import { PublicPageIntro } from './public-page-intro.component';

type FaqCategory = keyof Dictionary['faq']['categories'];
type FaqItem = Dictionary['faq']['items'][number];

/** Case-insensitive match on the question or the answer; works for Bangla as well. */
export function matchesFaq(item: FaqItem, query: string): boolean {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return true;
  return `${item.question} ${item.answer}`.toLocaleLowerCase().includes(needle);
}

/**
 * FAQ (`/faq`): questions grouped by General, Donors, Recipients, Food Safety and Verification
 * as an accordion, with a search box and a topic filter (FR-58). Native `<details>` keeps it
 * usable with a keyboard and a screen reader, even before the page's script loads.
 */
export function FaqPage() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const faq = dictionary.faq;
  const [query, setQuery] = React.useState('');
  const [topic, setTopic] = React.useState<FaqCategory | 'all'>('all');

  const categories = Object.keys(faq.categories) as FaqCategory[];
  const visible = faq.items.filter(
    (item) => (topic === 'all' || item.category === topic) && matchesFaq(item, query),
  );
  const filtering = query.trim() !== '' || topic !== 'all';

  const topicButton = (value: FaqCategory | 'all', label: string) => (
    <button
      key={value}
      type="button"
      aria-pressed={topic === value}
      onClick={() => setTopic(value)}
      className={cn(
        'min-h-9 rounded-lg border px-3 text-sm transition-colors duration-150 ease-calm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-1',
        topic === value
          ? 'border-stone-900 bg-stone-900 font-medium text-white'
          : 'border-stone-900/12 bg-white text-stone-700 hover:border-stone-900/20 hover:bg-stone-50',
      )}
    >
      {label}
    </button>
  );

  return (
    <div className="mx-auto max-w-3xl space-y-8 px-4 py-10 sm:px-6 sm:py-14">
      <PublicPageIntro title={faq.title} lead={faq.lead} />

      <div className="space-y-4" role="search">
        <div className="space-y-1.5">
          <label htmlFor="faq-search" className="text-sm font-medium text-stone-800">
            {faq.searchLabel}
          </label>
          <div className="relative">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500" />
            <Input
              id="faq-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={faq.searchPlaceholder}
              className="pl-9"
              autoComplete="off"
            />
          </div>
        </div>
        <div role="group" aria-label={faq.filterLabel} className="flex flex-wrap gap-2">
          {topicButton('all', faq.allTopics)}
          {categories.map((category) => topicButton(category, faq.categories[category]))}
        </div>
        <p role="status" aria-live="polite" className={cn('text-sm text-stone-600', !filtering && 'sr-only')}>
          {interpolate(faq.resultsCount, { count: visible.length, total: faq.items.length }, locale)}
        </p>
      </div>

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-stone-900/15 p-6 text-center text-stone-600">
          {faq.noResults}
        </p>
      ) : (
        categories
          .filter((category) => visible.some((item) => item.category === category))
          .map((category) => (
            <section key={category} aria-labelledby={`faq-${category}`} className="space-y-3">
              <h2 id={`faq-${category}`} className="font-display text-xl font-medium text-stone-900">
                {faq.categories[category]}
              </h2>
              <div className="divide-y divide-stone-900/8 rounded-xl border border-stone-900/8 bg-white">
                {visible
                  .filter((item) => item.category === category)
                  .map((item) => (
                    <details key={item.question} className="group" open={filtering && query.trim() !== '' ? true : undefined}>
                      <summary className="flex cursor-pointer list-none items-start justify-between gap-4 px-4 py-4 font-medium text-stone-900 hover:bg-stone-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-emerald-700 [&::-webkit-details-marker]:hidden">
                        <h3 className="text-base">{item.question}</h3>
                        <ChevronDown
                          aria-hidden="true"
                          className="mt-0.5 h-5 w-5 shrink-0 text-stone-500 transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <p className="px-4 pb-4 leading-relaxed text-stone-700">{item.answer}</p>
                    </details>
                  ))}
              </div>
            </section>
          ))
      )}

      <aside className="rounded-[20px] bg-paper p-6 sm:p-8">
        <p className="font-medium text-stone-900">{faq.stillHaveQuestions}</p>
        <Link
          href={ROUTES.PUBLIC.CONTACT}
          className="mt-2 inline-block rounded-sm font-medium text-stone-900 underline decoration-stone-900/25 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700"
        >
          {faq.contactLink}
        </Link>
      </aside>
    </div>
  );
}

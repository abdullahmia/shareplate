'use client';

import type { SupportedLocale } from '@shareplate/common';
import * as React from 'react';
import { useUiStore } from '@/lib/stores/ui.store';
import { cn } from '@/lib/utils/cn.utils';

/** Each language is named in its own script, whatever the active language is. */
const LANGUAGE_OPTIONS: { locale: SupportedLocale; label: string; name: string }[] = [
  { locale: 'en', label: 'EN', name: 'English' },
  { locale: 'bn', label: 'বাংলা', name: 'বাংলা' },
];

/**
 * Persistent `EN | বাংলা` toggle: switches the interface language at any time without losing
 * page state, and remembers the choice in this browser (UI-5, NFR-21).
 */
export function LanguageSwitcher({ className }: { className?: string }) {
  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);
  const groupLabel = useUiStore((s) => s.dictionary.language.groupLabel);

  return (
    <div
      role="group"
      aria-label={groupLabel}
      className={cn('inline-flex items-center rounded-lg border border-slate-300 bg-white p-0.5', className)}
    >
      {LANGUAGE_OPTIONS.map((option, index) => {
        const active = option.locale === locale;
        return (
          <React.Fragment key={option.locale}>
            {index > 0 && (
              <span aria-hidden="true" className="px-0.5 text-slate-300">
                |
              </span>
            )}
            <button
              type="button"
              lang={option.locale}
              aria-pressed={active}
              aria-label={option.name === option.label ? undefined : option.name}
              onClick={() => setLocale(option.locale)}
              className={cn(
                'min-h-8 min-w-10 rounded-md px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
                active ? 'bg-emerald-700 text-white' : 'text-slate-700 hover:bg-slate-100',
              )}
            >
              {option.label}
            </button>
          </React.Fragment>
        );
      })}
    </div>
  );
}

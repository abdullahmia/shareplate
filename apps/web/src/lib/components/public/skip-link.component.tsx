'use client';

import * as React from 'react';
import { useUiStore } from '@/lib/stores/ui.store';

/** First focusable element on every page: jumps past the navigation to `#main-content` (NFR-16). */
export function SkipLink() {
  const label = useUiStore((s) => s.dictionary.a11y.skipToContent);

  return (
    <a
      href="#main-content"
      className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-lg focus:bg-emerald-700 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
    >
      {label}
    </a>
  );
}

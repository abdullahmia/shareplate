'use client';

import * as React from 'react';
import { useUiStore } from '@/lib/stores/ui.store';

/**
 * Restores the language chosen earlier in this browser and keeps `<html lang>` in step with
 * the active language, so screen readers pronounce Bangla text correctly (UI-5, NFR-16).
 * Pages are prerendered in English; the saved language is applied right after hydration.
 */
export function LocaleSync() {
  const locale = useUiStore((s) => s.locale);
  const hydrateLocale = useUiStore((s) => s.hydrateLocale);

  React.useEffect(() => {
    hydrateLocale();
  }, [hydrateLocale]);

  React.useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
}

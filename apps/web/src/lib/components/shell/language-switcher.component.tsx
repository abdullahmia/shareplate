'use client';

import * as React from 'react';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button } from '@/lib/ui/button.ui';

/**
 * Switches interface language between English ('en') and Bangla ('bn') at any time (UI-5, NFR-21).
 */
export function LanguageSwitcher() {
  const locale = useUiStore((s) => s.locale);
  const toggleLocale = useUiStore((s) => s.toggleLocale);

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={toggleLocale}
      aria-label={locale === 'en' ? 'Switch language to Bangla' : 'Switch language to English'}
    >
      {locale === 'en' ? 'বাংলা' : 'EN'}
    </Button>
  );
}

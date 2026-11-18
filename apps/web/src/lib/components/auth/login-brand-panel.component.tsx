'use client';

import * as React from 'react';
import { BrandMark } from '@/lib/components/shell/brand-mark.component';
import { useUiStore } from '@/lib/stores/ui.store';

export function LoginBrandPanel() {
  const dictionary = useUiStore((s) => s.dictionary);

  return (
    <div className="flex flex-col justify-between rounded-2xl bg-emerald-900 p-8 text-white">
      <div className="rounded-lg bg-white/95 px-3 py-2 w-fit">
        <BrandMark />
      </div>
      <div className="mt-10 space-y-3">
        <h2 className="text-2xl font-bold leading-snug">{dictionary.home.heroTitle}</h2>
        <p className="text-sm text-emerald-100">{dictionary.home.heroSubtitle}</p>
      </div>
      <p className="mt-8 text-xs text-emerald-200">
        Every handover is verified with a one-time code for complete traceability.
      </p>
    </div>
  );
}

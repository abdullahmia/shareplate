'use client';

import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: React.ReactNode;
}

export function Dialog({ open, onOpenChange, title, description, children }: DialogProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div className={cn('w-full max-w-md rounded-2xl bg-white p-6 shadow-[0_16px_48px_rgb(0_0_0/0.16)]')}>
        <div className="mb-4 flex items-start justify-between">
          <div>
            <h2 id="dialog-title" className="text-lg font-medium text-stone-900">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-stone-600">{description}</p>}
          </div>
          <button
            type="button"
            aria-label="Close dialog"
            onClick={() => onOpenChange(false)}
            className="-mr-2 -mt-1 inline-flex h-8 w-8 items-center justify-center rounded-md text-stone-500 transition-colors duration-150 ease-calm hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

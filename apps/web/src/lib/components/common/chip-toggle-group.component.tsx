'use client';

import { Check } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface ChipToggleGroupProps {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  value: string[];
  onChange: (value: string[]) => void;
  error?: string;
}

/** Multi-select chips with `aria-pressed`, large enough to tap on mobile (FR-16, NFR-15). */
export function ChipToggleGroup({ id, label, options, value, onChange, error }: ChipToggleGroupProps) {
  const toggle = (option: string) =>
    onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]);

  return (
    <div role="group" aria-labelledby={`${id}-label`} className="space-y-1.5">
      <p id={`${id}-label`} className="text-sm font-medium text-stone-800">
        {label}
      </p>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => {
          const selected = value.includes(option.value);
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={selected}
              onClick={() => toggle(option.value)}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm transition-colors duration-150 ease-calm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
                selected
                  ? 'border-emerald-700/30 bg-emerald-50 font-medium text-emerald-900'
                  : 'border-stone-900/12 bg-white text-stone-700 hover:border-stone-900/20 hover:bg-stone-50',
              )}
            >
              {selected && <Check aria-hidden="true" strokeWidth={2} className="h-3.5 w-3.5" />}
              {option.label}
            </button>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

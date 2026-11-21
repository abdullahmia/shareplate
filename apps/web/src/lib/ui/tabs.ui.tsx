'use client';

import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface TabsProps {
  value: string;
  onValueChange: (value: string) => void;
  tabs: { value: string; label: string }[];
  className?: string;
  /** Accessible name of the tab list. */
  label?: string;
  /**
   * Links each tab to its panel: tab `${idPrefix}-tab-${value}` controls the element with id
   * `${idPrefix}-panel-${value}` (see `tabPanelProps`).
   */
  idPrefix?: string;
}

/** Props for the panel shown for `value` in a `<Tabs idPrefix>` list. */
export function tabPanelProps(idPrefix: string, value: string) {
  return {
    id: `${idPrefix}-panel-${value}`,
    role: 'tabpanel' as const,
    'aria-labelledby': `${idPrefix}-tab-${value}`,
    tabIndex: 0,
  };
}

/**
 * WAI-ARIA tabs: only the selected tab is in the Tab order, and the arrow, Home and End keys
 * move between tabs (NFR-16).
 */
export function Tabs({ value, onValueChange, tabs, className, label, idPrefix }: TabsProps) {
  const listRef = React.useRef<HTMLDivElement>(null);

  const select = (index: number) => {
    const tab = tabs[(index + tabs.length) % tabs.length];
    if (!tab) return;
    onValueChange(tab.value);
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]') ?? [];
    [...buttons].find((button) => button.dataset.value === tab.value)?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const current = tabs.findIndex((tab) => tab.value === value);
    const moves: Record<string, number> = {
      ArrowRight: current + 1,
      ArrowLeft: current - 1,
      Home: 0,
      End: tabs.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('inline-flex rounded-lg bg-stone-100 p-1 text-stone-600', className)}
    >
      {tabs.map((tab) => {
        const active = tab.value === value;
        return (
          <button
            key={tab.value}
            type="button"
            role="tab"
            data-value={tab.value}
            id={idPrefix ? `${idPrefix}-tab-${tab.value}` : undefined}
            aria-controls={idPrefix ? `${idPrefix}-panel-${tab.value}` : undefined}
            aria-selected={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onValueChange(tab.value)}
            className={cn(
              'rounded-md px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
              active ? 'bg-white text-stone-900 shadow-sm' : 'hover:text-stone-900',
            )}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

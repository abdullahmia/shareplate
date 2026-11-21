'use client';

import { ArrowRight, Check } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

/** One figure with its label; links through to the page behind it when `href` is set. */
export function StatCard({
  label,
  value,
  unit,
  hint,
  href,
  accent = false,
}: {
  label: string;
  value: React.ReactNode;
  unit?: string;
  hint?: string;
  href?: string;
  /** The one figure on the screen that carries the brand colour. */
  accent?: boolean;
}) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-sm text-stone-600">
        {label}
        {href ? (
          <ArrowRight
            aria-hidden="true"
            strokeWidth={1.5}
            className="h-4 w-4 text-stone-300 transition-colors duration-150 ease-calm group-hover:text-stone-600"
          />
        ) : null}
      </span>
      <span
        className={cn(
          'mt-3 block font-display text-[32px] font-medium leading-none tabular-nums',
          accent ? 'text-emerald-700' : 'text-stone-900',
        )}
      >
        {value}
        {unit ? <span className="ml-1 text-base font-normal text-stone-500">{unit}</span> : null}
      </span>
      {hint ? <span className="mt-2 block text-xs text-stone-500">{hint}</span> : null}
    </>
  );
  const className =
    'group block rounded-xl border border-stone-900/8 bg-white p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04)]';

  return href ? (
    <Link
      href={href}
      className={cn(
        className,
        'transition-colors duration-150 ease-calm hover:border-stone-900/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
      )}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** A titled card on a dashboard, with an optional "view all" link. */
export function Panel({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('rounded-xl border border-stone-900/8 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.04)]', className)}>
      <header className="flex items-start justify-between gap-4 border-b border-stone-900/8 px-5 py-4">
        <div>
          <h2 className="text-[15px] font-medium text-stone-900">{title}</h2>
          {description ? <p className="mt-0.5 text-[13px] text-stone-500">{description}</p> : null}
        </div>
        {action ? (
          <Link
            href={action.href}
            className="inline-flex shrink-0 items-center gap-1 rounded-sm text-[13px] font-medium text-stone-600 transition-colors duration-150 ease-calm hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {action.label}
            <ArrowRight aria-hidden="true" strokeWidth={1.5} className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </header>
      {children}
    </section>
  );
}

/** A row in a panel list: title, meta line and something on the right, linking to a detail page. */
export function PanelRow({
  href,
  title,
  meta,
  aside,
  leading,
}: {
  href: string;
  title: string;
  meta: React.ReactNode;
  aside?: React.ReactNode;
  leading?: React.ReactNode;
}) {
  return (
    <li>
      <Link
        href={href}
        className="flex items-center gap-4 px-5 py-4 transition-colors duration-150 ease-calm hover:bg-stone-50 focus-visible:bg-stone-50 focus-visible:outline-none"
      >
        {leading}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-stone-900">{title}</span>
          <span className="mt-0.5 block truncate text-[13px] text-stone-500">{meta}</span>
        </span>
        {aside ? <span className="shrink-0">{aside}</span> : null}
      </Link>
    </li>
  );
}

/** A square thumbnail for a listing: its first photo, or the first letter of its title. */
export function ListingThumb({ photo, title }: { photo?: string | null; title: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-paper font-display text-sm font-medium text-ink-2 ring-1 ring-inset ring-ink/8"
    >
      {photo ? <img src={photo} alt="" className="h-full w-full object-cover" /> : title.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Setup steps for a new account, ticked off from real account state. */
export function GettingStarted({
  title,
  steps,
}: {
  title: string;
  steps: { label: string; description: string; href: string; done: boolean }[];
}) {
  const doneCount = steps.filter((step) => step.done).length;
  return (
    <section className="rounded-xl border border-stone-900/8 bg-white shadow-[0_1px_2px_rgb(0_0_0/0.04)]">
      <header className="border-b border-stone-900/8 px-5 py-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[15px] font-medium text-stone-900">{title}</h2>
          <span className="font-mono text-xs tabular-nums text-stone-500">
            {doneCount}/{steps.length}
          </span>
        </div>
        <div aria-hidden="true" className="mt-3 h-1 overflow-hidden rounded-full bg-stone-100">
          <div className="h-full rounded-full bg-emerald-700" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
        </div>
      </header>
      <ol className="divide-y divide-stone-900/8">
        {steps.map((step) => (
          <li key={step.label}>
            <Link
              href={step.href}
              className="flex gap-3 px-5 py-4 transition-colors duration-150 ease-calm hover:bg-stone-50 focus-visible:bg-stone-50 focus-visible:outline-none"
            >
              <span
                aria-hidden="true"
                className={cn(
                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                  step.done ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-stone-300 bg-white',
                )}
              >
                {step.done ? <Check strokeWidth={2.5} className="h-3 w-3" /> : null}
              </span>
              <span className="min-w-0">
                <span className={cn('block text-sm font-medium', step.done ? 'text-stone-500 line-through' : 'text-stone-900')}>
                  {step.label}
                  <span className="sr-only">{step.done ? ' (done)' : ''}</span>
                </span>
                <span className="mt-0.5 block text-[13px] leading-5 text-stone-500">{step.description}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

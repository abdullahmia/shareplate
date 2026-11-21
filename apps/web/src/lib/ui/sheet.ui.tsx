'use client';

import { X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  children: React.ReactNode;
  /** `sm` for navigation, `lg` for detail panels. */
  size?: 'sm' | 'lg';
  /** Accessible name of the close button. */
  closeLabel?: string;
  /** Which edge the panel slides in from. */
  side?: 'left' | 'right';
  /**
   * The control that opens the sheet; focus returns to it on close. Without it, focus returns
   * to whatever had focus on open (Safari does not focus a button when it is clicked).
   */
  triggerRef?: React.RefObject<HTMLElement | null>;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Side drawer as a modal dialog (NFR-16): focus moves into it and stays there, Escape or a
 * click on the backdrop closes it, and focus returns to the control that opened it.
 */
export function Sheet({
  open,
  onOpenChange,
  title,
  children,
  size = 'sm',
  closeLabel = 'Close panel',
  side = 'right',
  triggerRef,
}: SheetProps) {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const titleId = React.useId();
  // Latest callback without re-running the open/close effect when a caller passes a new one
  const onOpenChangeRef = React.useRef(onOpenChange);
  React.useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  });

  React.useEffect(() => {
    if (!open) return;
    const opener = triggerRef?.current ?? (document.activeElement as HTMLElement | null);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onOpenChangeRef.current(false);
        return;
      }
      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      opener?.focus?.();
    };
  }, [open, triggerRef]);

  if (!open) return null;

  return (
    <div
      className={cn('fixed inset-0 z-50 flex bg-black/40', side === 'right' ? 'justify-end' : 'justify-start')}
      onClick={(event) => {
        if (event.target === event.currentTarget) onOpenChange(false);
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'h-full w-full overflow-y-auto bg-white p-6 shadow-[0_16px_48px_rgb(0_0_0/0.16)]',
          size === 'lg' ? 'max-w-xl' : 'max-w-sm',
        )}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id={titleId} className="text-base font-medium text-stone-900">
            {title}
          </h2>
          <button
            type="button"
            aria-label={closeLabel}
            onClick={() => onOpenChange(false)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-stone-600 transition-colors duration-150 ease-calm hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            <X aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px]" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

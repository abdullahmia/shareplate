import type { ClaimStatus } from '@shareplate/common';
import { Check, X } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

const STEPS = ['Listed', 'Claimed', 'Accepted', 'Collected', 'Closed'] as const;

/** Index of the furthest step reached on the happy path. */
const STEP_INDEX: Partial<Record<ClaimStatus, number>> = {
  claimed: 1,
  accepted: 2,
  collected: 3,
  closed: 4,
};

const END_STATE_LABELS: Partial<Record<ClaimStatus, string>> = {
  declined: 'Declined',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

export interface ClaimStatusStepperProps {
  status: ClaimStatus;
  /** Whether the claim was accepted before it ended, for cancelled/expired claims. */
  wasAccepted?: boolean;
}

/**
 * The claim lifecycle Listed -> Claimed -> Accepted -> Collected -> Closed (FR-33, Sec 7.3).
 * Declined, cancelled and expired claims stop at the last step reached and show the end state.
 */
export function ClaimStatusStepper({ status, wasAccepted = false }: ClaimStatusStepperProps) {
  const endLabel = END_STATE_LABELS[status];
  const reached = STEP_INDEX[status] ?? (wasAccepted ? 2 : 1);
  const steps = endLabel ? STEPS.slice(0, reached + 1) : STEPS;

  return (
    <ol aria-label="Claim progress" className="flex flex-wrap items-center gap-x-2 gap-y-3 text-sm">
      {steps.map((label, index) => {
        const done = index < reached || (!endLabel && index === reached && status === 'closed');
        const current = !endLabel && index === reached && status !== 'closed';
        return (
          <li
            key={label}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            <span
              className={cn(
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold',
                done && 'border-emerald-600 bg-emerald-600 text-white',
                current && 'border-emerald-600 bg-white text-emerald-700 ring-2 ring-emerald-100',
                !done && !current && 'border-slate-300 bg-white text-slate-400',
              )}
            >
              {done ? <Check className="h-4 w-4" aria-hidden="true" /> : index + 1}
            </span>
            <span className={cn('font-medium', done || current ? 'text-slate-900' : 'text-slate-400')}>
              {label}
              {done && <span className="sr-only"> (done)</span>}
              {current && <span className="sr-only"> (current)</span>}
            </span>
            {(index < steps.length - 1 || endLabel) && (
              <span aria-hidden="true" className="hidden h-px w-6 bg-slate-300 sm:block" />
            )}
          </li>
        );
      })}
      {endLabel && (
        <li aria-current="step" className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-red-300 bg-red-50 text-red-700">
            <X className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="font-medium text-red-700">{endLabel}</span>
        </li>
      )}
    </ol>
  );
}

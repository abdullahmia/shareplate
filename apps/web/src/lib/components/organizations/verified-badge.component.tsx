'use client';

import { BadgeCheck } from 'lucide-react';
import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface VerifiedBadgeProps {
  orgRole?: 'recipient' | 'donor';
  className?: string;
}

const TOOLTIPS: Record<NonNullable<VerifiedBadgeProps['orgRole']>, string> = {
  recipient: 'Verified organization: registration documents reviewed by Shareplat administrators.',
  donor: 'Verified business: trade documents reviewed by Shareplat administrators.',
};

/**
 * "Verified" badge for approved Recipient organizations and verified business Donors
 * (FR-12, FR-13). Keyboard-focusable so the explanatory tooltip is reachable (NFR-16).
 */
export function VerifiedBadge({ orgRole = 'recipient', className }: VerifiedBadgeProps) {
  const tooltipId = React.useId();

  return (
    <span className={cn('group relative inline-flex', className)}>
      <span
        tabIndex={0}
        aria-describedby={tooltipId}
        className="inline-flex items-center gap-1 rounded-md border border-emerald-700/15 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
        Verified
      </span>
      <span
        role="tooltip"
        id={tooltipId}
        className="pointer-events-none invisible absolute left-1/2 top-full z-20 mt-1.5 w-60 -translate-x-1/2 rounded-md bg-stone-900 px-2.5 py-1.5 text-xs font-normal text-white shadow-lg group-focus-within:visible group-hover:visible"
      >
        {TOOLTIPS[orgRole]}
      </span>
    </span>
  );
}

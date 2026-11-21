import { PackageCheck, Star } from 'lucide-react';
import * as React from 'react';
import type { ProfileStats } from '@/lib/types/listings.types';
import { cn } from '@/lib/utils/cn.utils';

/**
 * Compact track record (FR-47): "4.8 ★ (24) · 31 handovers", or "New on Shareplate" for
 * someone with no ratings or handovers yet.
 */
export function RatingSummary({ stats, className }: { stats: ProfileStats | undefined; className?: string }) {
  if (!stats) return null;
  const { averageRating, ratingCount, completedHandovers } = stats;
  const isNew = ratingCount === 0 && completedHandovers === 0;

  return (
    <span className={cn('inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-600', className)}>
      {isNew ? (
        <span>New on Shareplate</span>
      ) : (
        <>
          {averageRating !== null && (
            <span
              className="inline-flex items-center gap-0.5"
              aria-label={`Rated ${averageRating} out of 5 from ${ratingCount} rating${ratingCount === 1 ? '' : 's'}`}
            >
              <span className="font-medium text-stone-900" aria-hidden="true">
                {averageRating.toFixed(1)}
              </span>
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span aria-hidden="true">({ratingCount})</span>
            </span>
          )}
          <span className="inline-flex items-center gap-1">
            <PackageCheck strokeWidth={1.5} className="h-3.5 w-3.5 text-stone-500" aria-hidden="true" />
            {completedHandovers} handover{completedHandovers === 1 ? '' : 's'}
          </span>
        </>
      )}
    </span>
  );
}

'use client';

import Link from 'next/link';
import * as React from 'react';
import { TagList } from '@/lib/components/common/tag-list.component';
import { VerifiedBadge } from '@/lib/components/organizations/verified-badge.component';
import { RatingSummary } from '@/lib/components/profile/rating-summary.component';
import { DIETARY_TAG_OPTIONS } from '@/lib/constants/listings.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import type { ListingSummary } from '@/lib/types/listings.types';
import { formatLocalDateTime, formatRelativeToNow } from '@/lib/utils/date.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';

/** One available listing in the discover list (FR-22). */
export function ListingSummaryCard({ listing }: { listing: ListingSummary }) {
  const locale = useUiStore((s) => s.locale);
  const expiresInMinutes = (new Date(listing.expiresAt).getTime() - Date.now()) / 60_000;

  return (
    <li className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3">
      {listing.photos[0] ? (
        // eslint-disable-next-line @next/next/no-img-element -- storage URLs
        <img src={listing.photos[0]} alt="" className="h-20 w-20 shrink-0 rounded-lg object-cover" />
      ) : (
        <div aria-hidden="true" className="h-20 w-20 shrink-0 rounded-lg bg-emerald-50" />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <Link
            href={ROUTES.LISTING_DETAIL(listing.id)}
            className="truncate font-semibold text-slate-900 hover:underline"
          >
            {listing.title}
          </Link>
          <span
            className={
              expiresInMinutes < 120
                ? 'shrink-0 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700'
                : 'shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700'
            }
          >
            Expires {formatRelativeToNow(listing.expiresAt)}
          </span>
        </div>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
          {listing.donorName}
          {listing.donorVerified && <VerifiedBadge orgRole="donor" />}
          <span aria-hidden="true">·</span>
          {localizedName(listing.area, locale)}
          {listing.distanceKm !== null && (
            <>
              <span aria-hidden="true">·</span>
              {listing.distanceKm} km away
            </>
          )}
        </p>
        <RatingSummary stats={listing.donorStats} />
        <p className="text-sm text-slate-800">
          {listing.remainingQuantity} {localizedName(listing.unit, locale)} ·{' '}
          {localizedName(listing.category, locale)}
        </p>
        <p className="text-xs text-slate-600">
          Pickup {formatLocalDateTime(listing.pickupWindowStart, locale)} –{' '}
          {formatLocalDateTime(listing.pickupWindowEnd, locale)}
        </p>
        <TagList
          tags={[
            ...listing.dietaryTags.map((tag) => {
              const option = DIETARY_TAG_OPTIONS.find((o) => o.value === tag);
              return option ? (locale === 'bn' ? option.labelBn : option.labelEn) : tag;
            }),
            ...listing.allergens.map((a) => localizedName(a, locale)),
          ]}
        />
      </div>
    </li>
  );
}

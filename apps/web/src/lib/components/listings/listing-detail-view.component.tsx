'use client';

import { Lock, MapPin } from 'lucide-react';
import * as React from 'react';
import { DetailList } from '@/lib/components/common/detail-list.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TagList } from '@/lib/components/common/tag-list.component';
import { DIETARY_TAG_OPTIONS } from '@/lib/constants/listings.constants';
import { useGetListing } from '@/lib/services/listings/use-get-listing.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { ListingActions } from './listing-actions.component';
import { ListingStatusBadge } from './listing-status-badge.component';

/** `/listings/[id]`: listing details; the exact address only when the viewer may see it (FR-17). */
export function ListingDetailView({ listingId, notice }: { listingId: string; notice?: string | null }) {
  const locale = useUiStore((s) => s.locale);
  const { data: listing, isLoading, isError, error, refetch } = useGetListing(listingId);

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (isError || !listing) {
    return (
      <ErrorState
        message={extractFormErrorMessage(error, 'Could not load this listing')}
        onRetry={() => void refetch()}
      />
    );
  }

  const dietaryLabels = listing.dietaryTags.map((tag) => {
    const option = DIETARY_TAG_OPTIONS.find((o) => o.value === tag);
    return option ? (locale === 'bn' ? option.labelBn : option.labelEn) : tag;
  });
  const date = (value: string) => formatLocalDateTime(value, locale);
  const unit = localizedName(listing.unit, locale);

  return (
    <div className="space-y-6">
      <PageHeader title={listing.title} subtitle={`Shared by ${listing.donorName}`} actions={<ListingStatusBadge status={listing.status} />} />
      <FormAlert variant="success" message={notice ?? null} />

      {listing.viewer.canManage && (
        <section aria-label="Manage listing" className="rounded-xl border border-slate-200 bg-white p-4">
          <ListingActions
            listing={{ ...listing, ...listing.claimSummary }}
            showView={false}
            isOwner={listing.viewer.isOwner}
          />
          {listing.claimSummary && (
            <p className="mt-3 text-xs text-slate-600">
              {listing.claimSummary.pendingClaims} pending claim(s), {listing.claimSummary.acceptedClaims} accepted (
              {listing.claimSummary.acceptedQuantity} {unit} promised).
            </p>
          )}
        </section>
      )}

      {listing.photos.length > 0 && (
        <ul aria-label="Photos" className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {listing.photos.map((url, idx) => (
            <li key={url} className="aspect-square overflow-hidden rounded-lg border">
              {/* eslint-disable-next-line @next/next/no-img-element -- storage URLs */}
              <img src={url} alt={`${listing.title} photo ${idx + 1}`} className="h-full w-full object-cover" />
            </li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Food</h2>
          {listing.description && <p className="text-sm text-slate-700">{listing.description}</p>}
          <DetailList
            items={[
              { label: 'Category', value: localizedName(listing.category, locale) },
              { label: 'Quantity', value: `${listing.remainingQuantity} of ${listing.quantity} ${unit} available` },
              { label: 'Storage', value: listing.storageNotes },
              {
                label: 'Allergens',
                value: listing.allergens.length
                  ? listing.allergens.map((a) => localizedName(a, locale)).join(', ')
                  : 'None listed',
              },
            ]}
          />
          <TagList tags={dietaryLabels} />
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Timing</h2>
          <DetailList
            items={[
              { label: 'Prepared at', value: date(listing.preparedAt) },
              { label: 'Expires', value: date(listing.expiresAt) },
              { label: 'Pickup window', value: `${date(listing.pickupWindowStart)} – ${date(listing.pickupWindowEnd)}` },
              { label: 'Auto-accept first claim', value: listing.autoAcceptFirstClaim ? 'Yes' : 'No' },
            ]}
          />
        </section>

        <section className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <h2 className="text-base font-semibold text-slate-900">Pickup location</h2>
          {listing.privateLocation ? (
            <DetailList
              items={[
                { label: 'Area', value: localizedName(listing.area, locale) },
                { label: 'Exact address', value: listing.privateLocation.exactAddress },
                { label: 'Contact phone', value: listing.privateLocation.contactPhone },
                ...(listing.privateLocation.pickupInstructions
                  ? [{ label: 'Instructions', value: listing.privateLocation.pickupInstructions }]
                  : []),
              ]}
            />
          ) : (
            <div className="space-y-2 text-sm text-slate-700">
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                {localizedName(listing.area, locale)} (approximate area)
              </p>
              <p className="flex items-start gap-2 text-xs text-slate-600">
                <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                The exact pickup address is shared once the donor accepts your claim.
              </p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

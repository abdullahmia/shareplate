'use client';

import { Lock, MapPin } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ClaimBlockedNotice, ClaimForm } from '@/lib/components/claims/claim-form.component';
import { ClaimStatusBadge } from '@/lib/components/claims/claim-status-badge.component';
import { ListingClaimsPanel } from '@/lib/components/claims/listing-claims-panel.component';
import { VerifiedBadge } from '@/lib/components/organizations/verified-badge.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import { useGetMyProfile } from '@/lib/services/profile/use-get-my-profile.service';
import { useSessionStore } from '@/lib/stores/session.store';
import type { ListingDetail } from '@/lib/types/listings.types';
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
import { RatingSummary } from '@/lib/components/profile/rating-summary.component';
import { ReportButton } from '@/lib/components/reports/report-issue-dialog.component';
import { ListingActions } from './listing-actions.component';
import { ListingStatusBadge } from './listing-status-badge.component';

/** The Recipient's side of a listing: their claim's status, or the claim form (FR-24). */
function RecipientClaimSection({ listing }: { listing: ListingDetail }) {
  const locale = useUiStore((s) => s.locale);
  const organization = useGetMyOrganization();
  const profile = useGetMyProfile();
  const [justClaimed, setJustClaimed] = React.useState(false);
  const claim = listing.viewerClaim;
  const openClaim = claim && (claim.status === 'claimed' || claim.status === 'accepted');

  let body: React.ReactNode;
  if (openClaim) {
    body = (
      <div role="status" className="space-y-2 text-sm text-stone-700">
        <p className="flex flex-wrap items-center gap-2">
          You claimed {claim.quantity} {localizedName(listing.unit, locale)}. <ClaimStatusBadge status={claim.status} />
        </p>
        <p>
          {claim.status === 'accepted'
            ? 'The donor accepted your claim. The exact pickup address is shown below.'
            : 'The donor has been notified. You will be told as soon as they respond.'}{' '}
          <Link href={ROUTES.CLAIM_DETAIL(claim.id)} className="font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
            {claim.status === 'accepted' ? 'Pickup details & handover code' : 'View claim'}
          </Link>
        </p>
      </div>
    );
  } else if (listing.status !== 'listed' || listing.remainingQuantity <= 0) {
    body = <p className="text-sm text-stone-600">This listing is no longer open for claims.</p>;
  } else if (organization.isLoading) {
    body = null;
  } else if (organization.data?.verificationStatus !== 'approved') {
    body = <ClaimBlockedNotice />;
  } else {
    body = (
      <ClaimForm
        key={profile.data?.id ?? 'claim-form'}
        listing={listing}
        defaults={{
          collectorName: profile.data?.name,
          collectorPhone: profile.data?.phone ?? profile.data?.privateDetails.secondaryPhone ?? undefined,
        }}
        onClaimed={() => setJustClaimed(true)}
      />
    );
  }

  return (
    <section aria-labelledby="claim-section-title" className="space-y-3 rounded-xl border border-emerald-200 bg-white p-5">
      <h2 id="claim-section-title" className="text-base font-medium text-stone-900">
        {openClaim ? 'Your claim' : 'Claim this food'}
      </h2>
      {justClaimed && !openClaim ? (
        <p role="status" className="text-sm text-stone-600">
          Claim submitted. Updating...
        </p>
      ) : (
        body
      )}
    </section>
  );
}

/** `/listings/[id]`: listing details; the exact address only when the viewer may see it (FR-17). */
export function ListingDetailView({ listingId, notice }: { listingId: string; notice?: string | null }) {
  const locale = useUiStore((s) => s.locale);
  const role = useSessionStore((s) => s.user?.role);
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
      <div className="-mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        {listing.donorVerified && <VerifiedBadge orgRole="donor" />}
        <RatingSummary stats={listing.donorStats} />
        {!listing.viewer.isOwner && (
          <Link href={ROUTES.USER_PROFILE(listing.donorId)} className="text-xs font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
            View donor profile
          </Link>
        )}
        {!listing.viewer.canManage && (
          <ReportButton
            target={{ type: 'listing', id: listing.id, label: listing.title }}
            label="Report listing"
            defaultCategory={role === 'recipient' && listing.viewerClaim ? 'food_safety_or_quality' : undefined}
          />
        )}
      </div>
      <FormAlert variant="success" message={notice ?? null} />

      {listing.viewer.canManage && (
        <section aria-label="Manage listing" className="rounded-xl border border-stone-200 bg-white p-4">
          <ListingActions
            listing={{ ...listing, ...listing.claimSummary }}
            showView={false}
            isOwner={listing.viewer.isOwner}
          />
          {listing.claimSummary && (
            <p className="mt-3 text-xs text-stone-600">
              {listing.claimSummary.pendingClaims} pending claim(s), {listing.claimSummary.acceptedClaims} accepted (
              {listing.claimSummary.acceptedQuantity} {unit} promised).
            </p>
          )}
        </section>
      )}

      {listing.viewer.canManage && (
        <ListingClaimsPanel listingId={listing.id} canRespond={listing.viewer.isOwner} />
      )}
      {role === 'recipient' && <RecipientClaimSection listing={listing} />}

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
        <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-base font-medium text-stone-900">Food</h2>
          {listing.description && <p className="text-sm text-stone-700">{listing.description}</p>}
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

        <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="text-base font-medium text-stone-900">Timing</h2>
          <DetailList
            items={[
              { label: 'Prepared at', value: date(listing.preparedAt) },
              { label: 'Expires', value: date(listing.expiresAt) },
              { label: 'Pickup window', value: `${date(listing.pickupWindowStart)} – ${date(listing.pickupWindowEnd)}` },
              { label: 'Auto-accept first claim', value: listing.autoAcceptFirstClaim ? 'Yes' : 'No' },
            ]}
          />
        </section>

        <section className="space-y-3 rounded-xl border border-stone-200 bg-white p-5 lg:col-span-2">
          <h2 className="text-base font-medium text-stone-900">Pickup location</h2>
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
            <div className="space-y-2 text-sm text-stone-700">
              <p className="flex items-center gap-2">
                <MapPin strokeWidth={1.5} className="h-4 w-4 text-stone-500" aria-hidden="true" />
                {localizedName(listing.area, locale)} (approximate area)
              </p>
              <p className="flex items-start gap-2 text-xs text-stone-600">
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

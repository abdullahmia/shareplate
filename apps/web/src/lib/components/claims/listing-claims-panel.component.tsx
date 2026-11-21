'use client';

import Link from 'next/link';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { VerifiedBadge } from '@/lib/components/organizations/verified-badge.component';
import { RatingSummary } from '@/lib/components/profile/rating-summary.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useAcceptClaim, useDeclineClaim } from '@/lib/services/claims/use-claim-actions.service';
import { useGetListingClaims } from '@/lib/services/claims/use-get-claims.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { Claim } from '@/lib/types/claims.types';
import { Button } from '@/lib/ui/button.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { ClaimReasonDialog } from './claim-reason-dialog.component';
import { ClaimStatusBadge } from './claim-status-badge.component';
import { HandoverConfirmDialog } from './handover-confirm-dialog.component';

function ClaimRow({ claim, canRespond }: { claim: Claim; canRespond: boolean }) {
  const locale = useUiStore((s) => s.locale);
  const accept = useAcceptClaim();
  const decline = useDeclineClaim();
  const [declineOpen, setDeclineOpen] = React.useState(false);
  const [handoverOpen, setHandoverOpen] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const unit = localizedName(claim.listing.unit, locale);

  const handleAccept = async () => {
    setErrorMsg(null);
    try {
      await accept.mutateAsync(claim.id);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not accept this claim'));
    }
  };

  return (
    <li className="space-y-2 rounded-lg border border-stone-200 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={ROUTES.USER_PROFILE(claim.recipientId)} className="font-medium text-stone-900 hover:underline">
            {claim.organization.name}
          </Link>
          {claim.organization.verified && <VerifiedBadge orgRole="recipient" />}
          <ClaimStatusBadge status={claim.status} />
        </div>
        <span className="text-sm font-medium text-stone-900">
          {claim.quantity} {unit}
        </span>
      </div>
      <RatingSummary stats={claim.organization.stats} />
      <dl className="grid grid-cols-1 gap-1 text-xs text-stone-600 sm:grid-cols-2">
        <div>
          <dt className="inline">Pickup: </dt>
          <dd className="inline">
            {claim.estimatedArrivalAt ? formatLocalDateTime(claim.estimatedArrivalAt, locale) : '—'}
          </dd>
        </div>
        <div>
          <dt className="inline">Collector: </dt>
          <dd className="inline">
            {claim.collectorName} {claim.collectorPhone ? `(${claim.collectorPhone})` : ''}
          </dd>
        </div>
      </dl>
      {claim.noteToDonor && <p className="text-xs italic text-stone-700">“{claim.noteToDonor}”</p>}
      {claim.reason && claim.status !== 'claimed' && (
        <p className="text-xs text-stone-500">Reason: {claim.reason.replaceAll('_', ' ')}</p>
      )}
      <FormAlert variant="error" message={errorMsg} />
      <div className="flex flex-wrap items-center gap-2">
        {claim.status === 'claimed' && canRespond && (
          <>
            <Button size="sm" disabled={accept.isPending} onClick={() => void handleAccept()}>
              {accept.isPending ? 'Accepting...' : 'Accept'}
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDeclineOpen(true)}>
              Decline
            </Button>
          </>
        )}
        {claim.status === 'accepted' && canRespond && (
          <Button size="sm" onClick={() => setHandoverOpen(true)}>
            Enter handover code
          </Button>
        )}
        <Link
          href={ROUTES.CLAIM_DETAIL(claim.id)}
          className="text-xs font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900"
          aria-label={`View claim by ${claim.organization.name}`}
        >
          View claim
        </Link>
      </div>
      {canRespond && claim.status === 'accepted' && (
        <HandoverConfirmDialog claim={claim} open={handoverOpen} onOpenChange={setHandoverOpen} />
      )}
      <ClaimReasonDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title="Decline this claim?"
        description={`${claim.organization.name} will be notified that their claim was declined.`}
        confirmLabel="Decline claim"
        pendingLabel="Declining..."
        onConfirm={(reason) => decline.mutateAsync({ id: claim.id, body: { reason } })}
      />
    </li>
  );
}

/** Claims on the donor's listing with Accept/Decline (FR-25); updates live (UC-04). */
export function ListingClaimsPanel({ listingId, canRespond }: { listingId: string; canRespond: boolean }) {
  const { data: claims, isLoading, isError, error, refetch } = useGetListingClaims(listingId);

  return (
    <section aria-labelledby="listing-claims-title" className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
      <h2 id="listing-claims-title" className="text-base font-medium text-stone-900">
        Claims {claims ? `(${claims.length})` : ''}
      </h2>
      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : isError || !claims ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load claims')} onRetry={() => void refetch()} />
      ) : claims.length === 0 ? (
        <EmptyState title="No claims yet" description="Verified organizations nearby will see your listing and can claim it." />
      ) : (
        <ul aria-label="Claims on this listing" className="space-y-2">
          {claims.map((claim) => (
            <ClaimRow key={claim.id} claim={claim} canRespond={canRespond} />
          ))}
        </ul>
      )}
    </section>
  );
}

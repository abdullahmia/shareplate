'use client';

import { CheckCircle2, Lock, Phone } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { DetailList } from '@/lib/components/common/detail-list.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { VerifiedBadge } from '@/lib/components/organizations/verified-badge.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useAcceptClaim, useCancelClaim, useDeclineClaim } from '@/lib/services/claims/use-claim-actions.service';
import { useGetClaim, useGetHandoverDetails } from '@/lib/services/claims/use-get-claim.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import type { Claim, HandoverDetails } from '@/lib/types/claims.types';
import { Button } from '@/lib/ui/button.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { RatingSummary } from '@/lib/components/profile/rating-summary.component';
import { ReportButton } from '@/lib/components/reports/report-issue-dialog.component';
import { ClaimChatBox } from './claim-chat-box.component';
import { ClaimReasonDialog } from './claim-reason-dialog.component';
import { ClaimStatusBadge } from './claim-status-badge.component';
import { ClaimStatusStepper } from './claim-status-stepper.component';
import { HandoverCodeCard } from './handover-code-card.component';
import { HandoverConfirmDialog } from './handover-confirm-dialog.component';
import { PickupArrangementForm } from './pickup-arrangement-form.component';
import { PickupLocationCard } from './pickup-location-card.component';
import { RatingPrompt } from './rating-prompt.component';

const HANDOVER_STATUSES: Claim['status'][] = ['accepted', 'collected', 'closed'];

const END_STATE_MESSAGES: Partial<Record<Claim['status'], string>> = {
  declined: 'The donor declined this claim.',
  cancelled: 'This claim was cancelled.',
  expired: 'This claim expired because the food reached its expiry time.',
};

function readableReason(reason: string | null) {
  if (!reason) return null;
  if (reason === 'missed_pickup_window') return 'The food was not collected within the pickup window.';
  if (reason === 'fully_claimed') return 'All of the food was claimed by others.';
  return reason.replaceAll('_', ' ');
}

function HandoverComplete({ claim }: { claim: Claim }) {
  return (
    <section role="status" className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-5">
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
      <div className="text-sm text-emerald-900">
        <p className="font-medium">Handover complete</p>
        <p>
          {claim.collectedAt ? `Collected ${formatLocalDateTime(claim.collectedAt)}. ` : ''}
          Thank you for sharing food, not wasting it.
        </p>
      </div>
    </section>
  );
}

/** The Donor's view of the collector they are expecting (FR-29) and the code entry (FR-34). */
function ExpectedCollector({ claim, details }: { claim: Claim; details: HandoverDetails | undefined }) {
  const locale = useUiStore((s) => s.locale);
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const locked = details?.handover.locked ?? false;

  return (
    <section aria-labelledby="expected-collector-title" className="space-y-4 rounded-xl border border-emerald-200 bg-white p-5">
      <h2 id="expected-collector-title" className="text-base font-medium text-stone-900">
        Expected collector
      </h2>
      <DetailList
        items={[
          { label: 'Collector', value: claim.collectorName ?? '—' },
          {
            label: 'Phone',
            value: claim.collectorPhone ? (
              <a href={`tel:${claim.collectorPhone.replace(/[\s-]/g, '')}`} className="inline-flex items-center gap-1 text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {claim.collectorPhone}
              </a>
            ) : (
              '—'
            ),
          },
          {
            label: 'Estimated arrival',
            value: claim.estimatedArrivalAt ? formatLocalDateTime(claim.estimatedArrivalAt, locale) : '—',
          },
          { label: 'Organization', value: claim.organization.name },
        ]}
      />
      {locked ? (
        <FormAlert
          variant="error"
          message="Handover confirmation is locked after too many incorrect codes. Contact support to complete this pickup."
        />
      ) : (
        <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center">
          <Button onClick={() => setConfirmOpen(true)}>Enter handover code</Button>
          <p className="text-xs text-stone-600">
            When the collector arrives, ask for their 6-digit code before handing over the food.
          </p>
        </div>
      )}
      <HandoverConfirmDialog claim={claim} open={confirmOpen} onOpenChange={setConfirmOpen} />
    </section>
  );
}

/** Accept/Decline for a Donor looking at a pending claim (FR-25). */
function PendingClaimActions({ claim }: { claim: Claim }) {
  const accept = useAcceptClaim();
  const decline = useDeclineClaim();
  const [declineOpen, setDeclineOpen] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleAccept = async () => {
    setErrorMsg(null);
    try {
      await accept.mutateAsync(claim.id);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not accept this claim'));
    }
  };

  return (
    <section aria-label="Respond to claim" className="space-y-3 rounded-xl border border-amber-200 bg-white p-5">
      <p className="text-sm text-stone-700">{claim.organization.name} is waiting for your answer.</p>
      <FormAlert variant="error" message={errorMsg} />
      <div className="flex gap-2">
        <Button disabled={accept.isPending} onClick={() => void handleAccept()}>
          {accept.isPending ? 'Accepting...' : 'Accept'}
        </Button>
        <Button variant="outline" onClick={() => setDeclineOpen(true)}>
          Decline
        </Button>
      </div>
      <ClaimReasonDialog
        open={declineOpen}
        onOpenChange={setDeclineOpen}
        title="Decline this claim?"
        description={`${claim.organization.name} will be notified that their claim was declined.`}
        confirmLabel="Decline claim"
        pendingLabel="Declining..."
        onConfirm={(reason) => decline.mutateAsync({ id: claim.id, body: { reason } })}
      />
    </section>
  );
}

function CancelClaimButton({ claim, unit }: { claim: Claim; unit: string }) {
  const cancel = useCancelClaim();
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button variant="outline" className="text-red-700 hover:bg-red-50" onClick={() => setOpen(true)}>
        Cancel claim
      </Button>
      <ClaimReasonDialog
        open={open}
        onOpenChange={setOpen}
        title="Cancel this claim?"
        description={
          claim.status === 'accepted'
            ? `The ${claim.quantity} ${unit} go back to the listing so others can claim them.`
            : 'The donor will be told you no longer need this food.'
        }
        confirmLabel="Cancel claim"
        pendingLabel="Cancelling..."
        onConfirm={(reason) => cancel.mutateAsync({ id: claim.id, body: { reason } })}
      />
    </>
  );
}

/**
 * `/claims/[id]`: pickup and handover coordination for one claim (UC-05). The Recipient sees
 * the status timeline, the unlocked pickup location, the collection details form and the
 * handover code; the Donor sees the expected collector and enters the code. Both are asked to
 * rate each other once the handover closes. Updates live through Realtime (NFR-03).
 */
export function ClaimDetailPage({ claimId }: { claimId: string }) {
  const locale = useUiStore((s) => s.locale);
  const userId = useSessionStore((s) => s.user?.id);
  const { data: claim, isLoading, isError, error, refetch } = useGetClaim(claimId);
  const viewer = !claim ? null : claim.recipientId === userId ? 'recipient' : claim.listing.donorId === userId ? 'donor' : 'admin';
  const handoverVisible = !!claim && HANDOVER_STATUSES.includes(claim.status) && viewer !== 'admin';
  const handover = useGetHandoverDetails(claimId, { enabled: handoverVisible });

  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (isError || !claim) {
    return <ErrorState message={extractFormErrorMessage(error, 'Could not load this claim')} onRetry={() => void refetch()} />;
  }

  const unit = localizedName(claim.listing.unit, locale);
  const date = (value: string) => formatLocalDateTime(value, locale);
  const details = handoverVisible ? handover.data : undefined;
  const endMessage = END_STATE_MESSAGES[claim.status];
  const reason = readableReason(claim.reason);
  const open = claim.status === 'claimed' || claim.status === 'accepted';

  return (
    <div className="space-y-6">
      <PageHeader
        title={claim.listing.title}
        subtitle={
          viewer === 'donor'
            ? `Claimed by ${claim.organization.name}`
            : `${claim.quantity} ${unit} from ${claim.listing.donorName}`
        }
        actions={<ClaimStatusBadge status={claim.status} />}
      />

      <div className="-mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
        {viewer === 'donor' ? (
          <>
            <RatingSummary stats={claim.organization.stats} />
            <Link href={ROUTES.USER_PROFILE(claim.recipientId)} className="text-xs font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
              View organization profile
            </Link>
          </>
        ) : (
          <Link href={ROUTES.USER_PROFILE(claim.listing.donorId)} className="text-xs font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
            View donor profile
          </Link>
        )}
        {viewer !== 'admin' && (
          <ReportButton
            target={{ type: 'claim', id: claim.id, label: `Claim on "${claim.listing.title}"` }}
            defaultCategory={viewer === 'recipient' && claim.status === 'closed' ? 'food_safety_or_quality' : undefined}
          />
        )}
      </div>

      <section aria-label="Status" className="rounded-xl border border-stone-200 bg-white p-4">
        <ClaimStatusStepper status={claim.status} wasAccepted={!!claim.acceptedAt} />
      </section>

      {endMessage && <FormAlert variant="info" message={[endMessage, reason].filter(Boolean).join(' ')} />}
      {claim.status === 'closed' && <HandoverComplete claim={claim} />}

      {viewer === 'recipient' && claim.status === 'claimed' && (
        <p role="status" className="flex items-start gap-2 rounded-xl border border-stone-200 bg-white p-4 text-sm text-stone-700">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
          The donor has been notified. The exact pickup address and your handover code appear here once they accept.
        </p>
      )}

      {handoverVisible && handover.isLoading && <LoadingSkeleton rows={2} />}
      {handoverVisible && handover.isError && (
        <ErrorState
          message={extractFormErrorMessage(handover.error, 'Could not load the pickup details')}
          onRetry={() => void handover.refetch()}
        />
      )}

      {viewer === 'recipient' && details?.handoverCode && <HandoverCodeCard code={details.handoverCode} />}
      {viewer === 'recipient' && details?.handover.locked && (
        <FormAlert
          variant="error"
          message="The donor entered too many incorrect codes, so confirmation is locked. Contact support to complete this pickup."
        />
      )}
      {viewer === 'recipient' && details?.pickup && claim.status === 'accepted' && (
        <PickupLocationCard pickup={details.pickup} donorName={claim.listing.donorName} />
      )}

      {viewer === 'donor' && claim.status === 'claimed' && <PendingClaimActions claim={claim} />}
      {viewer === 'donor' && claim.status === 'accepted' && <ExpectedCollector claim={claim} details={details} />}

      {HANDOVER_STATUSES.includes(claim.status) && (
        <ClaimChatBox claimId={claim.id} readOnly={viewer === 'admin'} />
      )}

      {viewer === 'recipient' && open && <PickupArrangementForm claim={claim} />}

      {details && claim.status === 'closed' && (
        <RatingPrompt
          claimId={claim.id}
          counterpartyName={viewer === 'donor' ? claim.organization.name : claim.listing.donorName}
          rating={details.rating}
        />
      )}

      <section aria-labelledby="claim-summary-title" className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="claim-summary-title" className="text-base font-medium text-stone-900">
            Claim details
          </h2>
          <Link href={ROUTES.LISTING_DETAIL(claim.listing.id)} className="text-sm font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
            View listing
          </Link>
        </div>
        <DetailList
          items={[
            { label: 'Quantity', value: `${claim.quantity} ${unit}` },
            {
              label: 'Organization',
              value: (
                <span className="inline-flex flex-wrap items-center gap-2">
                  {claim.organization.name}
                  {claim.organization.verified && <VerifiedBadge orgRole="recipient" />}
                </span>
              ),
            },
            { label: 'Donor', value: claim.listing.donorName },
            { label: 'Area', value: localizedName(claim.listing.area, locale) },
            { label: 'Pickup window', value: `${date(claim.listing.pickupWindowStart)} – ${date(claim.listing.pickupWindowEnd)}` },
            { label: 'Claimed', value: date(claim.createdAt) },
            ...(viewer !== 'donor' && claim.collectorName
              ? [{ label: 'Collector', value: `${claim.collectorName} (${claim.collectorPhone ?? '—'})` }]
              : []),
            ...(claim.noteToDonor ? [{ label: 'Note to donor', value: claim.noteToDonor }] : []),
          ]}
        />
      </section>

      {open && viewer !== 'admin' && (
        <div className="flex justify-end">
          <CancelClaimButton claim={claim} unit={unit} />
        </div>
      )}
    </div>
  );
}

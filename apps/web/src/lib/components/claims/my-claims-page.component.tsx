'use client';

import Link from 'next/link';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { MY_CLAIM_TABS } from '@/lib/constants/listings.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useAcceptClaim, useCancelClaim } from '@/lib/services/claims/use-claim-actions.service';
import { useGetMyClaims } from '@/lib/services/claims/use-get-claims.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import type { Claim } from '@/lib/types/claims.types';
import { Button } from '@/lib/ui/button.ui';
import { Tabs } from '@/lib/ui/tabs.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { ClaimReasonDialog } from './claim-reason-dialog.component';
import { ClaimStatusBadge } from './claim-status-badge.component';

function ClaimCard({ claim, viewer }: { claim: Claim; viewer: 'donor' | 'recipient' }) {
  const locale = useUiStore((s) => s.locale);
  const cancel = useCancelClaim();
  const accept = useAcceptClaim();
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const unit = localizedName(claim.listing.unit, locale);
  const open = claim.status === 'claimed' || claim.status === 'accepted';

  const handleAccept = async () => {
    setErrorMsg(null);
    try {
      await accept.mutateAsync(claim.id);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not accept this claim'));
    }
  };

  return (
    <li className="space-y-2 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={ROUTES.CLAIM_DETAIL(claim.id)}
          className="text-base font-semibold text-slate-900 hover:underline"
        >
          {claim.listing.title}
        </Link>
        <ClaimStatusBadge status={claim.status} />
      </div>
      <dl className="grid grid-cols-1 gap-1 text-xs text-slate-600 sm:grid-cols-2">
        <div>
          <dt className="inline">{viewer === 'donor' ? 'Claimed by: ' : 'Donor: '}</dt>
          <dd className="inline">{viewer === 'donor' ? claim.organization.name : claim.listing.donorName}</dd>
        </div>
        <div>
          <dt className="inline">Quantity: </dt>
          <dd className="inline">
            {claim.quantity} {unit}
          </dd>
        </div>
        <div>
          <dt className="inline">Area: </dt>
          <dd className="inline">{localizedName(claim.listing.area, locale)}</dd>
        </div>
        <div>
          <dt className="inline">Pickup: </dt>
          <dd className="inline">
            {claim.estimatedArrivalAt ? formatLocalDateTime(claim.estimatedArrivalAt, locale) : '—'}
          </dd>
        </div>
      </dl>
      {claim.reason && !open && (
        <p className="text-xs text-slate-500">Reason: {claim.reason.replaceAll('_', ' ')}</p>
      )}
      <FormAlert variant="error" message={errorMsg} />
      {open && (
        <div className="flex flex-wrap gap-2">
          {claim.status === 'accepted' && (
            <Link
              href={ROUTES.CLAIM_DETAIL(claim.id)}
              className="inline-flex h-8 items-center rounded-lg bg-emerald-600 px-3 text-xs font-medium text-white hover:bg-emerald-700"
            >
              {viewer === 'donor' ? 'Confirm Handover' : 'Pickup & Handover Code'}
            </Link>
          )}
          {viewer === 'donor' && claim.status === 'claimed' && (
            <Button size="sm" disabled={accept.isPending} onClick={() => void handleAccept()}>
              Accept
            </Button>
          )}
          <Button size="sm" variant="outline" className="text-red-700 hover:bg-red-50" onClick={() => setCancelOpen(true)}>
            Cancel Claim
          </Button>
        </div>
      )}
      <ClaimReasonDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="Cancel this claim?"
        description={
          claim.status === 'accepted'
            ? `The ${claim.quantity} ${unit} go back to the listing so others can claim them.`
            : 'The donor will be told you no longer need this food.'
        }
        confirmLabel="Cancel Claim"
        pendingLabel="Cancelling..."
        onConfirm={(reason) => cancel.mutateAsync({ id: claim.id, body: { reason } })}
      />
    </li>
  );
}

/**
 * `/claims`: a Recipient's claims with cancel (FR-27, UI-6), or for a Donor the claims on their
 * listings (FR-25). Updates live as claims change (UC-04).
 */
export function MyClaimsPage() {
  const role = useSessionStore((s) => s.user?.role);
  const viewer = role === 'donor' ? 'donor' : 'recipient';
  const [tab, setTab] = React.useState(MY_CLAIM_TABS[0]!.value);
  const statuses = MY_CLAIM_TABS.find((t) => t.value === tab)!.statuses;
  const { data, isLoading, isError, error, refetch } = useGetMyClaims({ statuses });

  return (
    <div className="space-y-6">
      <PageHeader
        title={viewer === 'donor' ? 'Claims on My Listings' : 'My Claims'}
        subtitle={
          viewer === 'donor'
            ? 'Requests from verified organizations for your food.'
            : 'Track the food you have claimed and cancel if plans change.'
        }
        actions={
          viewer === 'recipient' ? (
            <Link
              href={ROUTES.DISCOVER}
              className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
            >
              Find Food
            </Link>
          ) : undefined
        }
      />
      <Tabs
        value={tab}
        onValueChange={setTab}
        tabs={MY_CLAIM_TABS.map((t) => ({
          value: t.value,
          label: data ? `${t.label} (${t.statuses.reduce((sum, s) => sum + data.statusCounts[s], 0)})` : t.label,
        }))}
      />
      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : isError || !data ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load claims')} onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          title="No claims here"
          description={viewer === 'donor' ? 'Claims appear here as organizations request your food.' : 'Browse available food to make your first claim.'}
        />
      ) : (
        <ul aria-label="Claims" className="space-y-3">
          {data.items.map((claim) => (
            <ClaimCard key={claim.id} claim={claim} viewer={viewer} />
          ))}
        </ul>
      )}
    </div>
  );
}

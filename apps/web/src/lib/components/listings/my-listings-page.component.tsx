'use client';

import { Package, Plus } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { VerificationStatusBanner } from '@/lib/components/organizations/verification-status-banner.component';
import { MY_LISTING_TAB_OPTIONS } from '@/lib/constants/listings.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyListings } from '@/lib/services/listings/use-get-my-listings.service';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { MyListingItem } from '@/lib/types/listings.types';
import { Button, buttonClassName } from '@/lib/ui/button.ui';
import { Tabs } from '@/lib/ui/tabs.ui';
import { formatLocalDateTime, formatRelativeToNow } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { ListingActions } from './listing-actions.component';
import { ListingStatusBadge } from './listing-status-badge.component';

type Tab = (typeof MY_LISTING_TAB_OPTIONS)[number]['value'];

const EMPTY_MESSAGES: Record<Tab, string> = {
  active: 'You have no active listings. Post what you have and nearby verified organizations can claim it.',
  paused: 'No paused listings.',
  completed: 'Listings appear here once their food has been handed over.',
  inactive: 'No expired or cancelled listings.',
};

const newListingLinkClass = buttonClassName();

function ListingCard({ listing }: { listing: MyListingItem }) {
  const locale = useUiStore((s) => s.locale);
  const isOpen = listing.status === 'listed' || listing.status === 'paused' || listing.status === 'fully_claimed';

  return (
    <li className="flex flex-col gap-3 rounded-xl border border-stone-200 bg-white p-4 sm:flex-row">
      {listing.photos[0] ? (
        // eslint-disable-next-line @next/next/no-img-element -- storage URLs
        <img
          src={listing.photos[0]}
          alt=""
          className="h-24 w-full shrink-0 rounded-lg object-cover sm:w-24"
        />
      ) : (
        <div aria-hidden="true" className="hidden h-24 w-24 shrink-0 rounded-lg bg-stone-100 sm:block" />
      )}
      <div className="min-w-0 flex-1 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={ROUTES.LISTING_DETAIL(listing.id)}
            className="truncate text-base font-medium text-stone-900 hover:underline"
          >
            {listing.title}
          </Link>
          <ListingStatusBadge status={listing.status} />
        </div>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-stone-600 sm:grid-cols-2">
          <div>
            <dt className="sr-only">Quantity</dt>
            <dd>
              {listing.remainingQuantity} of {listing.quantity} {localizedName(listing.unit, locale)} left
            </dd>
          </div>
          <div>
            <dt className="sr-only">Area</dt>
            <dd>{localizedName(listing.area, locale)}</dd>
          </div>
          <div>
            <dt className="sr-only">Pickup window</dt>
            <dd>
              Pickup {formatLocalDateTime(listing.pickupWindowStart, locale)} –{' '}
              {formatLocalDateTime(listing.pickupWindowEnd, locale)}
            </dd>
          </div>
          <div>
            <dt className="sr-only">Expiry</dt>
            <dd>
              {isOpen ? `Expires ${formatRelativeToNow(listing.expiresAt)}` : `Expired at ${formatLocalDateTime(listing.expiresAt, locale)}`}
            </dd>
          </div>
        </dl>
        <ListingActions listing={listing} />
      </div>
    </li>
  );
}

const POST_BLOCKED_REASON_ID = 'listings-post-blocked-reason';

/** `/listings`: the Donor's listings by tab with quick actions (UI-2, FR-18, FR-20). */
export function MyListingsPage() {
  const [tab, setTab] = React.useState<Tab>('active');
  const [page, setPage] = React.useState(1);
  const { data, isLoading, isError, error, refetch } = useGetMyListings({ tab, page });
  const { data: organization, isLoading: isOrgLoading } = useGetMyOrganization();
  const isVerifiedDonor = organization?.verificationStatus === 'approved';

  return (
    <div className="space-y-6">
      <PageHeader
        title="My listings"
        subtitle="Manage your posted food: edit, pause, cancel or post again."
        actions={
          isVerifiedDonor ? (
            <Link href={ROUTES.NEW_LISTING} className={newListingLinkClass}>
              <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
              Post surplus food
            </Link>
          ) : (
            <Button disabled aria-describedby={POST_BLOCKED_REASON_ID}>
              <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
              Post surplus food
            </Button>
          )
        }
      />
      {!isOrgLoading && !isVerifiedDonor && (
        <VerificationStatusBanner
          organization={organization ?? null}
          orgRole="donor"
          descriptionId={POST_BLOCKED_REASON_ID}
        />
      )}
      <div className="overflow-x-auto">
        <Tabs
          value={tab}
          onValueChange={(value) => {
            setTab(value as Tab);
            setPage(1);
          }}
          tabs={MY_LISTING_TAB_OPTIONS.map((option) => ({
            value: option.value,
            label: data ? `${option.label} (${data.tabCounts[option.value]})` : option.label,
          }))}
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : isError || !data ? (
        <ErrorState
          message={extractFormErrorMessage(error, 'Could not load your listings')}
          onRetry={() => void refetch()}
        />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Nothing here yet"
          description={EMPTY_MESSAGES[tab]}
          action={
            tab === 'active' ? (
              isVerifiedDonor ? (
                <Link href={ROUTES.NEW_LISTING} className={newListingLinkClass}>
                  Post surplus food
                </Link>
              ) : (
                <Link href={ROUTES.VERIFICATION} className={newListingLinkClass}>
                  Start verification
                </Link>
              )
            ) : undefined
          }
        />
      ) : (
        <>
          <ul aria-label="Listings" className="space-y-3">
            {data.items.map((listing) => (
              <ListingCard key={listing.id} listing={listing} />
            ))}
          </ul>
          {data.meta.totalPages > 1 && (
            <div className="flex items-center justify-between text-sm text-stone-600">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                Previous
              </Button>
              <span>
                Page {data.meta.page} of {data.meta.totalPages}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= data.meta.totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

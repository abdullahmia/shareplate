'use client';

import { LISTING_EDITABLE_STATUSES, type ListingStatus } from '@shareplate/common';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetListing } from '@/lib/services/listings/use-get-listing.service';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { ListingWizard } from './listing-wizard.component';

/** `/listings/[id]/edit`: edit a listing that has not been picked up (FR-18). */
export function EditListingPage({ listingId }: { listingId: string }) {
  const router = useRouter();
  const { data: listing, isLoading, isError, error, refetch } = useGetListing(listingId);

  const header = <PageHeader title="Edit listing" subtitle="Changes are visible to recipients right away." />;
  if (isLoading) return <LoadingSkeleton rows={5} />;
  if (isError || !listing) {
    return (
      <ErrorState message={extractFormErrorMessage(error, 'Could not load this listing')} onRetry={() => void refetch()} />
    );
  }

  const editable = (LISTING_EDITABLE_STATUSES as readonly ListingStatus[]).includes(listing.status);
  if (!listing.viewer.canManage || !editable) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          title="This listing can't be edited"
          description="Only active, paused or fully claimed listings that you own can be changed."
          action={
            <Link href={ROUTES.LISTING_DETAIL(listing.id)} className="text-sm font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
              Back to listing
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {header}
      <ListingWizard
        mode="edit"
        listing={listing}
        onCompleted={(updated) => router.push(`${ROUTES.LISTING_DETAIL(updated.id)}?saved=1`)}
      />
    </div>
  );
}

'use client';

import { LISTING_EDITABLE_STATUSES, type ListingStatus } from '@shareplate/common';
import Link from 'next/link';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useTogglePauseListing } from '@/lib/services/listings/use-manage-listing.service';
import { Button, buttonClassName } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { CancelListingDialog } from './cancel-listing-dialog.component';

export interface ListingActionsProps {
  listing: {
    id: string;
    title: string;
    status: ListingStatus;
    pendingClaims?: number;
    acceptedClaims?: number;
  };
  /** Hide the "View" link when already on the detail page. */
  showView?: boolean;
  /** Repeat and pause apply only to the owning donor (admins can edit and cancel). */
  isOwner?: boolean;
}

const linkClass = buttonClassName({ variant: 'outline', size: 'sm' });

/** Quick actions for a donor listing: view, edit, pause/resume, cancel, repeat (FR-18, FR-20). */
export function ListingActions({ listing, showView = true, isOwner = true }: ListingActionsProps) {
  const pauseMutation = useTogglePauseListing();
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const editable = (LISTING_EDITABLE_STATUSES as readonly ListingStatus[]).includes(listing.status);
  const canPause = isOwner && (listing.status === 'listed' || listing.status === 'paused');

  const togglePause = async () => {
    setErrorMsg(null);
    try {
      await pauseMutation.mutateAsync(listing.id);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not update the listing'));
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {showView && (
          <Link href={ROUTES.LISTING_DETAIL(listing.id)} className={linkClass}>
            View{listing.pendingClaims ? ` · ${listing.pendingClaims} claim${listing.pendingClaims === 1 ? '' : 's'}` : ''}
          </Link>
        )}
        {editable && (
          <Link
            href={ROUTES.EDIT_LISTING(listing.id)}
            className={linkClass}
            title="Change the details of this listing"
          >
            Edit
          </Link>
        )}
        {canPause && (
          <Button
            variant="outline"
            size="sm"
            disabled={pauseMutation.isPending}
            onClick={() => void togglePause()}
            title={
              listing.status === 'paused'
                ? 'Show this listing to recipients again'
                : 'Hide this listing from recipients for now'
            }
          >
            {pauseMutation.isPending
              ? 'Updating...'
              : listing.status === 'paused'
                ? 'Resume'
                : 'Pause'}
          </Button>
        )}
        {editable && (
          <Button
            variant="outline"
            size="sm"
            className="text-red-700 hover:bg-red-50"
            onClick={() => setCancelOpen(true)}
            title="Remove this listing permanently"
          >
            Cancel listing
          </Button>
        )}
        {isOwner && (
          <Link
            href={ROUTES.REPEAT_LISTING(listing.id)}
            className={cn(linkClass, 'border-emerald-300 text-emerald-800 hover:bg-emerald-50')}
            title="Post a new listing with these details"
          >
            Repeat listing
          </Link>
        )}
      </div>
      <FormAlert variant="error" message={errorMsg} />
      <CancelListingDialog listing={listing} open={cancelOpen} onOpenChange={setCancelOpen} />
    </div>
  );
}

'use client';

import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { useCancelListing } from '@/lib/services/listings/use-manage-listing.service';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export interface CancelListingDialogProps {
  listing: { id: string; title: string; pendingClaims?: number; acceptedClaims?: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirmation before cancelling a listing; open claims are cancelled too (FR-18, UI-6). */
export function CancelListingDialog({ listing, open, onOpenChange }: CancelListingDialogProps) {
  const cancelMutation = useCancelListing();
  const [reason, setReason] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const openClaims = (listing.pendingClaims ?? 0) + (listing.acceptedClaims ?? 0);

  const handleConfirm = async () => {
    setErrorMsg(null);
    try {
      await cancelMutation.mutateAsync({
        id: listing.id,
        body: { reason: reason.trim() || undefined },
      });
      onOpenChange(false);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not cancel the listing'));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Cancel this listing?"
      description={`"${listing.title}" will be removed from search. This cannot be undone.`}
    >
      <div className="space-y-4">
        {openClaims > 0 && (
          <FormAlert
            variant="info"
            message={`${openClaims} open claim${openClaims === 1 ? '' : 's'} will be cancelled and the recipients notified.`}
          />
        )}
        <FormAlert variant="error" message={errorMsg} />
        <FormTextareaField
          id="cancel-listing-reason"
          label="Reason (optional, shared with recipients)"
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep Listing
          </Button>
          <Button
            variant="destructive"
            disabled={cancelMutation.isPending}
            onClick={() => void handleConfirm()}
          >
            {cancelMutation.isPending ? 'Cancelling...' : 'Cancel Listing'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

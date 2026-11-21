'use client';

import { adminRemoveListingSchema } from '@shareplate/validations';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { useRemoveListing } from '@/lib/services/admin/use-admin.service';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export interface RemoveListingDialogProps {
  listing: { id: string; title: string; openClaims: number };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Confirmation with a mandatory reason before an admin removes a listing (FR-54, UI-6). */
export function RemoveListingDialog({ listing, open, onOpenChange }: RemoveListingDialogProps) {
  const remove = useRemoveListing();
  const [reason, setReason] = React.useState('');
  const [fieldError, setFieldError] = React.useState<string | undefined>();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleConfirm = async () => {
    setErrorMsg(null);
    const parsed = adminRemoveListingSchema.safeParse({ reason });
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.reason?.[0]);
      return;
    }
    setFieldError(undefined);
    try {
      await remove.mutateAsync({ id: listing.id, reason: parsed.data.reason });
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(extractFormErrorMessage(error, 'Could not remove the listing'));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Remove this listing?"
      description={`"${listing.title}" will be taken off Shareplate. The Donor is told why. This cannot be undone.`}
    >
      <div className="space-y-4">
        {listing.openClaims > 0 && (
          <FormAlert
            variant="info"
            message={`${listing.openClaims} open claim${listing.openClaims === 1 ? '' : 's'} will be cancelled and the recipients notified.`}
          />
        )}
        <FormAlert variant="error" message={errorMsg} />
        <FormTextareaField
          id="remove-listing-reason"
          label="Reason (shared with the Donor and kept in the audit log)"
          rows={3}
          value={reason}
          error={fieldError}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Keep Listing
          </Button>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => void handleConfirm()}>
            {remove.isPending ? 'Removing...' : 'Remove Listing'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

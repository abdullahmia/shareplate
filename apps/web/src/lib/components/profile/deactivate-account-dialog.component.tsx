'use client';

import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { useDeactivateAccount } from '@/lib/services/profile/use-deactivate-account.service';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export interface DeactivateAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeactivated?: () => void;
}

/**
 * Confirmation dialog for destructive account deactivation & personal data deletion (FR-07, NFR-14, UI-6).
 */
export function DeactivateAccountDialog({
  open,
  onOpenChange,
  onDeactivated,
}: DeactivateAccountDialogProps) {
  const deactivateMutation = useDeactivateAccount();
  const [reason, setReason] = React.useState('');
  const [requestDeletion, setRequestDeletion] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const handleConfirm = async () => {
    setErrorMsg(null);
    try {
      await deactivateMutation.mutateAsync({
        reason: reason.trim() || undefined,
        requestPersonalDataDeletion: requestDeletion,
      });
      onOpenChange(false);
      onDeactivated?.();
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Failed to deactivate account'));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Deactivate Your Account?"
      description="Deactivating your account will immediately sign you out and cancel any open listings or pending claims."
    >
      <div className="space-y-4">
        <FormAlert variant="error" message={errorMsg} />

        <FormTextareaField
          id="deactivate-reason"
          label="Reason for leaving (optional)"
          placeholder="Let us know how we can improve..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />

        <label
          htmlFor="deactivate-delete-pii"
          className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-900"
        >
          <input
            id="deactivate-delete-pii"
            type="checkbox"
            checked={requestDeletion}
            onChange={(e) => setRequestDeletion(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-red-300 text-red-600 focus:ring-red-600"
          />
          <span>
            Also request permanent deletion/anonymization of my personal data within 30 days
            (NFR-14). Historical anonymous handover counts will be preserved for platform audit.
          </span>
        </label>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            disabled={deactivateMutation.isPending}
            onClick={() => void handleConfirm()}
          >
            {deactivateMutation.isPending ? 'Deactivating...' : 'Confirm Deactivation'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

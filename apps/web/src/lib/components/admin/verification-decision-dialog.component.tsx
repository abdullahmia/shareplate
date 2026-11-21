'use client';

import type { VerificationDecision } from '@shareplate/common';
import { adminVerificationDecisionSchema } from '@shareplate/validations';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { useSubmitVerificationDecision } from '@/lib/services/admin/use-submit-verification-decision.service';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

const DECISION_COPY: Record<
  VerificationDecision,
  { title: string; description: string; confirm: string; variant: 'default' | 'destructive' }
> = {
  approved: {
    title: 'Approve organization?',
    description: 'The organization gets the Verified badge and recipients can start claiming food.',
    confirm: 'Approve',
    variant: 'default',
  },
  info_requested: {
    title: 'Request more information?',
    description: 'The organization will see your note exactly as written and can resubmit.',
    confirm: 'Send Request',
    variant: 'default',
  },
  rejected: {
    title: 'Reject organization?',
    description: 'The organization will see your reason and cannot claim food unless it resubmits.',
    confirm: 'Reject',
    variant: 'destructive',
  },
};

export interface VerificationDecisionDialogProps {
  organizationId: string;
  organizationName: string;
  decision: VerificationDecision | null;
  onOpenChange: (open: boolean) => void;
  onDecided?: () => void;
}

/**
 * Confirms an admin verification decision; a reason is mandatory to reject or request
 * information and is recorded in the audit log (FR-10, FR-56, UI-6).
 */
export function VerificationDecisionDialog({
  organizationId,
  organizationName,
  decision,
  onOpenChange,
  onDecided,
}: VerificationDecisionDialogProps) {
  const decisionMutation = useSubmitVerificationDecision(organizationId);
  const [reason, setReason] = React.useState('');
  const [reasonError, setReasonError] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    setReason('');
    setReasonError(null);
    setErrorMsg(null);
  }, [decision]);

  if (!decision) return null;
  const copy = DECISION_COPY[decision];

  const handleConfirm = async () => {
    setErrorMsg(null);
    const parsed = adminVerificationDecisionSchema.safeParse({
      decision,
      reason: reason.trim() || undefined,
    });
    if (!parsed.success) {
      setReasonError(parsed.error.flatten().fieldErrors.reason?.[0] ?? 'Invalid reason');
      return;
    }
    setReasonError(null);
    try {
      await decisionMutation.mutateAsync(parsed.data);
      onOpenChange(false);
      onDecided?.();
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Failed to record the decision'));
    }
  };

  return (
    <Dialog
      open
      onOpenChange={onOpenChange}
      title={copy.title}
      description={`${organizationName}: ${copy.description}`}
    >
      <div className="space-y-4">
        <FormAlert variant="error" message={errorMsg} />
        <FormTextareaField
          id="verification-decision-reason"
          label={decision === 'approved' ? 'Note (optional)' : 'Reason (required)'}
          placeholder={
            decision === 'info_requested'
              ? 'e.g. Please upload a clearer copy of your registration certificate.'
              : 'Explain the decision for the organization and the audit log.'
          }
          value={reason}
          error={reasonError ?? undefined}
          onChange={(e) => setReason(e.target.value)}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            variant={copy.variant}
            disabled={decisionMutation.isPending}
            onClick={() => void handleConfirm()}
          >
            {decisionMutation.isPending ? 'Saving...' : copy.confirm}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

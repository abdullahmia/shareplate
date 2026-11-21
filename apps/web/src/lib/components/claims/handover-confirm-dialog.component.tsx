'use client';

import { HANDOVER_CODE_LENGTH } from '@shareplate/common';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { useConfirmHandover } from '@/lib/services/claims/use-claim-actions.service';
import type { Claim } from '@/lib/types/claims.types';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { HandoverCodeInput } from './handover-code-input.component';

export interface HandoverConfirmDialogProps {
  claim: Claim;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmed?: (claim: Claim) => void;
}

/**
 * The Donor enters the 6-digit code the collector shows to confirm the food was handed over
 * (FR-34). A wrong code says how many attempts are left; the server locks after too many.
 */
export function HandoverConfirmDialog({ claim, open, onOpenChange, onConfirmed }: HandoverConfirmDialogProps) {
  const confirm = useConfirmHandover();
  const [code, setCode] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const complete = new RegExp(`^\\d{${HANDOVER_CODE_LENGTH}}$`).test(code);

  const close = (next: boolean) => {
    if (!next) {
      setCode('');
      setErrorMsg(null);
    }
    onOpenChange(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!complete) {
      setErrorMsg('Enter all 6 digits of the handover code');
      return;
    }
    setErrorMsg(null);
    try {
      const closed = await confirm.mutateAsync({ id: claim.id, body: { handoverCode: code } });
      close(false);
      onConfirmed?.(closed);
    } catch (err) {
      setCode('');
      setErrorMsg(extractFormErrorMessage(err, 'Could not confirm the handover'));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={close}
      title="Confirm handover"
      description={`Ask ${claim.collectorName ?? 'the collector'} from ${claim.organization.name} for their 6-digit handover code and enter it here.`}
    >
      <form method="post" onSubmit={(e) => void submit(e)} noValidate aria-label="Confirm handover" className="space-y-4">
        <HandoverCodeInput value={code} onChange={setCode} disabled={confirm.isPending} invalid={!!errorMsg} />
        <FormAlert variant="error" message={errorMsg} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => close(false)}>
            Go back
          </Button>
          <Button type="submit" disabled={confirm.isPending || !complete}>
            {confirm.isPending ? 'Confirming...' : 'Confirm handover'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

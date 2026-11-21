'use client';

import { adminModerateUserSchema } from '@shareplate/validations';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { useReactivateUser, useSuspendUser } from '@/lib/services/admin/use-admin.service';
import type { AdminUserDetail } from '@/lib/types/admin.types';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { cn } from '@/lib/utils/cn.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export interface ModerateUserDialogProps {
  user: AdminUserDetail;
  mode: 'suspend' | 'reactivate';
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Suspend, ban or reactivate an account with a mandatory reason (FR-53, UI-6). The reason
 * is shown to the user and kept in the audit log (FR-56).
 */
export function ModerateUserDialog({ user, mode, open, onOpenChange }: ModerateUserDialogProps) {
  const suspend = useSuspendUser();
  const reactivate = useReactivateUser();
  const [sanction, setSanction] = React.useState<'suspended' | 'banned'>('suspended');
  const [reason, setReason] = React.useState('');
  const [fieldError, setFieldError] = React.useState<string | undefined>();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const pending = suspend.isPending || reactivate.isPending;
  const isSuspend = mode === 'suspend';
  // A suspended account can still be escalated to a ban
  const canSuspend = user.status !== 'suspended';

  React.useEffect(() => {
    if (open) {
      setReason('');
      setFieldError(undefined);
      setErrorMsg(null);
      setSanction(user.status === 'suspended' ? 'banned' : 'suspended');
    }
  }, [open, user.status]);

  const handleConfirm = async () => {
    setErrorMsg(null);
    const parsed = adminModerateUserSchema.safeParse({ reason });
    if (!parsed.success) {
      setFieldError(parsed.error.flatten().fieldErrors.reason?.[0]);
      return;
    }
    setFieldError(undefined);
    try {
      if (isSuspend) {
        await suspend.mutateAsync({ id: user.id, body: { reason: parsed.data.reason, status: sanction } });
      } else {
        await reactivate.mutateAsync({ id: user.id, reason: parsed.data.reason });
      }
      onOpenChange(false);
    } catch (error) {
      setErrorMsg(extractFormErrorMessage(error, 'Could not update the account'));
    }
  };

  const verb = !isSuspend ? 'Reactivate' : sanction === 'banned' ? 'Ban' : 'Suspend';

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={`${verb} ${user.name}?`}
      description={
        isSuspend
          ? 'They will be signed out and cannot use Shareplate. Their open listings and claims are cancelled, and the other parties are told.'
          : 'They can sign in and use Shareplate again. Cancelled listings and claims are not restored.'
      }
    >
      <div className="space-y-4">
        {isSuspend && (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-stone-700">Action</legend>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: 'suspended', label: 'Suspend', hint: 'Temporary; can be reactivated', disabled: !canSuspend },
                  { value: 'banned', label: 'Ban', hint: 'For serious or repeated abuse', disabled: false },
                ] as const
              ).map((option) => (
                <label
                  key={option.value}
                  className={cn(
                    'flex cursor-pointer flex-col rounded-lg border p-3 text-sm',
                    sanction === option.value ? 'border-red-400 bg-red-50' : 'border-stone-200',
                    option.disabled && 'cursor-not-allowed opacity-50',
                  )}
                >
                  <span className="flex items-center gap-2 font-medium text-stone-900">
                    <input
                      type="radio"
                      name="sanction"
                      value={option.value}
                      checked={sanction === option.value}
                      disabled={option.disabled}
                      onChange={() => setSanction(option.value)}
                    />
                    {option.label}
                  </span>
                  <span className="mt-1 text-xs text-stone-500">{option.hint}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <FormAlert variant="error" message={errorMsg} />
        <FormTextareaField
          id="moderate-user-reason"
          label="Reason (shared with the user and kept in the audit log)"
          rows={3}
          value={reason}
          error={fieldError}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button variant={isSuspend ? 'destructive' : 'default'} disabled={pending} onClick={() => void handleConfirm()}>
            {pending ? 'Saving...' : `${verb} account`}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}

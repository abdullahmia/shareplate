'use client';

import {
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  type PasswordResetConfirmInput,
  type PasswordResetRequestInput,
} from '@shareplate/validations';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { usePasswordResetConfirm } from '@/lib/services/auth/use-password-reset-confirm.service';
import { usePasswordResetRequest } from '@/lib/services/auth/use-password-reset-request.service';
import { Button } from '@/lib/ui/button.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export function ForgotPasswordForm() {
  const [step, setStep] = React.useState<'request' | 'confirm'>('request');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const requestMutation = usePasswordResetRequest();
  const confirmMutation = usePasswordResetConfirm();

  const requestForm = useZodForm(passwordResetRequestSchema, {
    defaultValues: { identifier: '' },
  });

  const confirmForm = useZodForm(passwordResetConfirmSchema, {
    defaultValues: { identifier: '', token: '', newPassword: '' },
  });

  const onRequestSubmit = async (values: PasswordResetRequestInput) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await requestMutation.mutateAsync(values);
      confirmForm.setValue('identifier', values.identifier);
      setSuccessMessage('Password reset instructions / OTP sent.');
      setStep('confirm');
    } catch (err) {
      setErrorMessage(extractFormErrorMessage(err, 'Could not request password reset'));
    }
  };

  const onConfirmSubmit = async (values: PasswordResetConfirmInput) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      await confirmMutation.mutateAsync(values);
      setSuccessMessage('Password has been reset! You may now sign in.');
    } catch (err) {
      setErrorMessage(extractFormErrorMessage(err, 'Failed to reset password'));
    }
  };

  return (
    <div className="space-y-4">
      <FormAlert variant="error" message={errorMessage} />
      <FormAlert variant="success" message={successMessage} />

      {step === 'request' ? (
        <form
          method="post"
          onSubmit={requestForm.handleSubmit(onRequestSubmit)}
          noValidate
          className="space-y-4"
        >
          <FormTextField
            id="reset-identifier"
            label="Email or Phone Number"
            placeholder="you@example.com or +88017..."
            error={requestForm.formState.errors.identifier?.message}
            {...requestForm.register('identifier')}
          />
          <Button type="submit" className="w-full" disabled={requestMutation.isPending}>
            {requestMutation.isPending ? 'Sending...' : 'Send Reset Code'}
          </Button>
        </form>
      ) : (
        <form
          method="post"
          onSubmit={confirmForm.handleSubmit(onConfirmSubmit)}
          noValidate
          className="space-y-4"
        >
          <FormTextField
            id="reset-token"
            label="Reset Token or 6-Digit OTP"
            placeholder="Enter token or OTP"
            error={confirmForm.formState.errors.token?.message}
            {...confirmForm.register('token')}
          />
          <FormTextField
            id="reset-new-password"
            type="password"
            label="New Password (minimum 8 characters)"
            placeholder="••••••••"
            error={confirmForm.formState.errors.newPassword?.message}
            {...confirmForm.register('newPassword')}
          />
          <Button type="submit" className="w-full" disabled={confirmMutation.isPending}>
            {confirmMutation.isPending ? 'Updating...' : 'Confirm New Password'}
          </Button>
        </form>
      )}
    </div>
  );
}

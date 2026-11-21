'use client';

import {
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  type PasswordResetConfirmInput,
  type PasswordResetRequestInput,
} from '@shareplate/validations';
import { ArrowLeft, AtSign, Check, CheckCircle2, KeyRound, Lock } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { usePasswordResetConfirm } from '@/lib/services/auth/use-password-reset-confirm.service';
import { usePasswordResetRequest } from '@/lib/services/auth/use-password-reset-request.service';
import { buttonClassName } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import {
  AuthHeader,
  AuthSubmitButton,
  authInputClass,
  authLinkClass,
  PasswordField,
  PasswordStrengthMeter,
} from './auth-ui.component';

type Step = 'request' | 'confirm' | 'done';

const STEPS = [
  { key: 'request', label: 'Request code' },
  { key: 'confirm', label: 'New password' },
] as const;

/** Two-step progress: request a code, then choose a new password. */
function StepIndicator({ step }: { step: Step }) {
  const currentIndex = step === 'request' ? 0 : step === 'confirm' ? 1 : 2;
  return (
    <ol className="mb-8 flex items-center gap-3" aria-label="Progress">
      {STEPS.map((item, index) => {
        const done = index < currentIndex;
        const current = index === currentIndex;
        return (
          <li key={item.key} className="flex flex-1 items-center gap-3" aria-current={current ? 'step' : undefined}>
            <span
              className={cn(
                'flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-xs font-medium transition-colors duration-150 ease-calm',
                done && 'bg-emerald-700 text-white',
                current && 'bg-stone-900 text-white',
                !done && !current && 'border border-stone-900/12 text-stone-500',
              )}
            >
              {done ? <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
            </span>
            <span className={cn('text-sm font-medium', current || done ? 'text-stone-900' : 'text-stone-500')}>{item.label}</span>
            {index < STEPS.length - 1 ? (
              <span aria-hidden="true" className={cn('h-px flex-1', done ? 'bg-emerald-700' : 'bg-stone-900/12')} />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}

export function ForgotPasswordForm() {
  const [step, setStep] = React.useState<Step>('request');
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

  const newPassword = confirmForm.watch('newPassword') ?? '';
  const sentTo = confirmForm.watch('identifier');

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
      setStep('done');
    } catch (err) {
      setErrorMessage(extractFormErrorMessage(err, 'Failed to reset password'));
    }
  };

  if (step === 'done') {
    return (
      <div className="text-center">
        <span
          aria-hidden="true"
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700"
        >
          <CheckCircle2 strokeWidth={1.5} className="h-6 w-6" />
        </span>
        <h1 className="mt-6 font-display text-3xl font-medium text-stone-900">
          Password updated
        </h1>
        <p role="status" className="mt-3 text-[15px] leading-6 text-stone-600">
          {successMessage}
        </p>
        <Link
          href={ROUTES.LOGIN}
          className={cn(buttonClassName({ size: 'lg' }), 'mt-8 w-full')}
        >
          Continue to sign in
        </Link>
      </div>
    );
  }

  return (
    <div>
      {step === 'request' ? (
        <AuthHeader
          title="Forgot your password?"
          description="Enter the email or phone number on your account and we'll send you a reset code."
        />
      ) : (
        <AuthHeader
          title="Set a new password"
          description={
            sentTo ? (
              <>
                Enter the code we sent to <span className="font-medium text-stone-900">{sentTo}</span> and choose a
                new password.
              </>
            ) : (
              'Enter the code we sent you and choose a new password.'
            )
          }
        />
      )}

      <StepIndicator step={step} />

      <div className="space-y-5">
        <FormAlert variant="error" message={errorMessage} />
        <FormAlert variant="success" message={successMessage} />

        {step === 'request' ? (
          <form
            key="request"
            method="post"
            onSubmit={requestForm.handleSubmit(onRequestSubmit)}
            noValidate
            className="space-y-5"
          >
            <FormTextField
              id="reset-identifier"
              label="Email or phone number"
              placeholder="you@example.com or +88017..."
              autoComplete="username"
              startIcon={<AtSign />}
              className={authInputClass}
              error={requestForm.formState.errors.identifier?.message}
              {...requestForm.register('identifier')}
            />
            <AuthSubmitButton loading={requestMutation.isPending} loadingLabel="Sending..." disabled={requestMutation.isPending}>
              Send reset code
            </AuthSubmitButton>
          </form>
        ) : (
          <form
            key="confirm"
            method="post"
            onSubmit={confirmForm.handleSubmit(onConfirmSubmit)}
            noValidate
            className="space-y-5"
          >
            <FormTextField
              id="reset-token"
              label="Reset token or 6-digit OTP"
              placeholder="Enter token or OTP"
              autoComplete="one-time-code"
              startIcon={<KeyRound />}
              className={authInputClass}
              error={confirmForm.formState.errors.token?.message}
              {...confirmForm.register('token')}
            />
            <div className="space-y-3">
              <PasswordField
                id="reset-new-password"
                label="New Password (minimum 8 characters)"
                placeholder="••••••••"
                autoComplete="new-password"
                startIcon={<Lock />}
                error={confirmForm.formState.errors.newPassword?.message}
                {...confirmForm.register('newPassword')}
              />
              <PasswordStrengthMeter password={newPassword} />
            </div>
            <AuthSubmitButton loading={confirmMutation.isPending} loadingLabel="Updating..." disabled={confirmMutation.isPending}>
              Confirm new password
            </AuthSubmitButton>
            <p className="text-center text-sm text-stone-600">
              Wrong account?{' '}
              <button
                type="button"
                onClick={() => {
                  setErrorMessage(null);
                  setSuccessMessage(null);
                  setStep('request');
                }}
                className={authLinkClass}
              >
                Use a different email or phone
              </button>
            </p>
          </form>
        )}
      </div>

      <p className="mt-8 text-center text-sm">
        <Link href={ROUTES.LOGIN} className={cn(authLinkClass, 'inline-flex items-center gap-1.5')}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

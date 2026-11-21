'use client';

import {
  passwordResetConfirmSchema,
  passwordResetRequestSchema,
  type PasswordResetConfirmInput,
  type PasswordResetRequestInput,
} from '@shareplate/validations';
import { ArrowLeft, AtSign, Check, CheckCircle2, KeyRound, Lock, ShieldEllipsis } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { usePasswordResetConfirm } from '@/lib/services/auth/use-password-reset-confirm.service';
import { usePasswordResetRequest } from '@/lib/services/auth/use-password-reset-request.service';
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
                'flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors duration-300',
                done && 'bg-emerald-600 text-white',
                current && 'bg-emerald-100 text-emerald-800 ring-2 ring-emerald-500',
                !done && !current && 'bg-slate-100 text-slate-500',
              )}
            >
              {done ? <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={3} /> : index + 1}
            </span>
            <span className={cn('text-sm font-medium', current || done ? 'text-slate-900' : 'text-slate-500')}>{item.label}</span>
            {index < STEPS.length - 1 ? (
              <span aria-hidden="true" className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-slate-200">
                <span
                  className={cn(
                    'absolute inset-y-0 left-0 rounded-full bg-emerald-500 transition-[width] duration-500',
                    done ? 'w-full' : 'w-0',
                  )}
                />
              </span>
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
          className="animate-pop-in mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 ring-8 ring-emerald-50"
        >
          <CheckCircle2 className="h-8 w-8" />
        </span>
        <h1 className="animate-pop-in mt-6 font-display text-3xl font-bold tracking-tight text-slate-900 [animation-delay:80ms]">
          Password updated
        </h1>
        <p role="status" className="animate-pop-in mt-2 text-[15px] text-slate-600 [animation-delay:140ms]">
          {successMessage}
        </p>
        <Link
          href={ROUTES.LOGIN}
          className="animate-pop-in group mt-8 inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 text-[15px] font-semibold text-white shadow-lg shadow-emerald-700/20 transition duration-200 [animation-delay:200ms] hover:-translate-y-0.5 hover:bg-emerald-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 focus-visible:ring-offset-2"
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
          icon={KeyRound}
          title="Forgot your password?"
          description="No worries. Enter the email or phone number on your account and we'll send you a reset code."
        />
      ) : (
        <AuthHeader
          icon={ShieldEllipsis}
          title="Set a new password"
          description={
            sentTo ? (
              <>
                Enter the code we sent to <span className="font-semibold text-slate-900">{sentTo}</span> and choose a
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
            className="animate-pop-in space-y-5"
          >
            <FormTextField
              id="reset-identifier"
              label="Email or Phone Number"
              placeholder="you@example.com or +88017..."
              autoComplete="username"
              startIcon={<AtSign />}
              className={authInputClass}
              error={requestForm.formState.errors.identifier?.message}
              {...requestForm.register('identifier')}
            />
            <AuthSubmitButton loading={requestMutation.isPending} loadingLabel="Sending..." disabled={requestMutation.isPending}>
              Send Reset Code
            </AuthSubmitButton>
          </form>
        ) : (
          <form
            key="confirm"
            method="post"
            onSubmit={confirmForm.handleSubmit(onConfirmSubmit)}
            noValidate
            className="animate-pop-in space-y-5"
          >
            <FormTextField
              id="reset-token"
              label="Reset Token or 6-Digit OTP"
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
              Confirm New Password
            </AuthSubmitButton>
            <p className="text-center text-sm text-slate-600">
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

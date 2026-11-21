'use client';

import { verifyOtpSchema, type VerifyOtpInput } from '@shareplate/validations';
import { ArrowLeft, AtSign, MailCheck, RotateCw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useResendOtp } from '@/lib/services/auth/use-resend-otp.service';
import { useVerifyOtp } from '@/lib/services/auth/use-verify-otp.service';
import { Label } from '@/lib/ui/label.ui';
import { cn } from '@/lib/utils/cn.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { getRoleHomeRoute, VERIFIED_PARAM } from '@/lib/utils/redirect.utils';
import { AuthHeader, AuthSubmitButton, authInputClass, authLinkClass } from './auth-ui.component';

/** Query parameter the registration form uses to pass the email or phone to verify. */
export const OTP_IDENTIFIER_PARAM = 'identifier';

const CODE_LENGTH = 6;
const RESEND_COOLDOWN_SECONDS = 30;

export interface OtpVerifyFormProps {
  defaultIdentifier?: string;
  onVerified?: () => void;
}

/** Seconds left before another code may be requested, ticking down once per second. */
function useCooldown() {
  const [seconds, setSeconds] = React.useState(0);
  React.useEffect(() => {
    if (seconds <= 0) return;
    const timer = window.setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [seconds]);
  return { seconds, start: () => setSeconds(RESEND_COOLDOWN_SECONDS) };
}

export function OtpVerifyForm({ defaultIdentifier = '', onVerified }: OtpVerifyFormProps) {
  const router = useRouter();
  const verifyOtpMutation = useVerifyOtp();
  const resendOtpMutation = useResendOtp();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);
  const [codeFocused, setCodeFocused] = React.useState(false);
  const cooldown = useCooldown();

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useZodForm(verifyOtpSchema, {
    defaultValues: {
      identifier: defaultIdentifier,
      code: '',
    },
  });

  const code = watch('code') ?? '';
  const identifier = watch('identifier') ?? '';
  const codeField = register('code');

  // Prefill the email or phone the user just registered with
  React.useEffect(() => {
    const fromUrl = new URLSearchParams(window.location.search).get(OTP_IDENTIFIER_PARAM);
    if (fromUrl && !getValues('identifier')) {
      setValue('identifier', fromUrl);
    }
  }, [getValues, setValue]);

  const onSubmit = async (values: VerifyOtpInput) => {
    setServerError(null);
    setInfoMessage(null);
    try {
      const result = await verifyOtpMutation.mutateAsync(values);
      setInfoMessage('Account verified and activated!');
      onVerified?.();
      // Signed in when Supabase issued a session; otherwise the user signs in with a password
      router.replace(
        result.accessToken
          ? getRoleHomeRoute(result.user.role)
          : `${ROUTES.LOGIN}?${VERIFIED_PARAM}=1`,
      );
    } catch (err) {
      setServerError(extractFormErrorMessage(err, 'Invalid or expired OTP'));
    }
  };

  const handleResend = async () => {
    setServerError(null);
    setInfoMessage(null);
    const current = getValues('identifier');
    if (!current || current.trim().length < 3) {
      setServerError('Please enter your email or phone number first');
      return;
    }
    try {
      await resendOtpMutation.mutateAsync({ identifier: current });
      setInfoMessage(`A new 6-digit OTP has been sent to ${current}.`);
      cooldown.start();
    } catch (err) {
      setServerError(extractFormErrorMessage(err, 'Failed to resend OTP'));
    }
  };

  const activeIndex = Math.min(code.length, CODE_LENGTH - 1);
  const codeErrorId = errors.code ? 'otp-code-error' : undefined;

  return (
    <div>
      <AuthHeader
        icon={MailCheck}
        title="Check your inbox"
        description={
          identifier.trim() ? (
            <>
              Enter the 6-digit code we sent to <span className="font-semibold text-slate-900">{identifier}</span> to
              activate your account.
            </>
          ) : (
            'Enter the 6-digit code we sent you to activate your account.'
          )
        }
      />

      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="animate-pop-in space-y-6 [animation-delay:200ms]">
        <FormAlert variant="error" message={serverError} />
        <FormAlert variant="success" message={infoMessage} />

        <FormTextField
          id="otp-identifier"
          label="Email or Phone Number"
          placeholder="you@example.com or +88017..."
          autoComplete="username"
          startIcon={<AtSign />}
          className={authInputClass}
          error={errors.identifier?.message}
          {...register('identifier')}
        />

        <div className="space-y-2">
          <Label htmlFor="otp-code">6-Digit Verification Code (OTP)</Label>
          <div className="relative">
            {/* Visual boxes; the real input sits invisibly on top so typing, paste and autofill just work */}
            <div aria-hidden="true" className="grid grid-cols-6 gap-2 sm:gap-3">
              {Array.from({ length: CODE_LENGTH }, (_, index) => {
                const char = code[index];
                const active = codeFocused && index === activeIndex && code.length < CODE_LENGTH;
                return (
                  <div
                    key={index}
                    className={cn(
                      'flex h-14 items-center justify-center rounded-xl border-2 font-display text-2xl font-bold transition duration-150 sm:h-16',
                      char ? 'border-emerald-500 bg-emerald-50 text-emerald-900' : 'border-slate-200 bg-slate-50/60 text-slate-900',
                      active && 'scale-105 border-emerald-500 bg-white ring-4 ring-emerald-500/15',
                      errors.code && !char && 'border-red-300 bg-red-50/40',
                    )}
                  >
                    {char ?? (active ? <span className="h-6 w-0.5 animate-pulse rounded bg-emerald-600" /> : null)}
                  </div>
                );
              })}
            </div>
            <input
              id="otp-code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              aria-invalid={Boolean(errors.code)}
              aria-describedby={codeErrorId}
              className="absolute inset-0 h-full w-full cursor-text opacity-0"
              {...codeField}
              onChange={(event) => {
                event.target.value = event.target.value.replace(/\D/g, '').slice(0, CODE_LENGTH);
                void codeField.onChange(event);
              }}
              onFocus={() => setCodeFocused(true)}
              onBlur={(event) => {
                setCodeFocused(false);
                void codeField.onBlur(event);
              }}
            />
          </div>
          {errors.code && (
            <p id={codeErrorId} role="alert" className="text-xs font-medium text-red-700">
              {errors.code.message}
            </p>
          )}
        </div>

        <AuthSubmitButton
          loading={verifyOtpMutation.isPending}
          loadingLabel="Verifying..."
          disabled={isSubmitting || verifyOtpMutation.isPending}
        >
          Verify & Activate Account
        </AuthSubmitButton>

        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-slate-600">
          <span>Didn&apos;t get a code?</span>
          <button
            type="button"
            disabled={resendOtpMutation.isPending || cooldown.seconds > 0}
            onClick={() => void handleResend()}
            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-semibold text-emerald-700 transition-colors hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent"
          >
            <RotateCw aria-hidden="true" className={cn('h-3.5 w-3.5', resendOtpMutation.isPending && 'animate-spin')} />
            {resendOtpMutation.isPending
              ? 'Sending...'
              : cooldown.seconds > 0
                ? `Resend OTP in ${cooldown.seconds}s`
                : 'Resend OTP'}
          </button>
        </div>
      </form>

      <p className="mt-8 text-center text-sm">
        <Link href={ROUTES.LOGIN} className={cn(authLinkClass, 'inline-flex items-center gap-1.5')}>
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

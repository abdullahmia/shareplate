'use client';

import { verifyOtpSchema, type VerifyOtpInput } from '@shareplate/validations';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useResendOtp } from '@/lib/services/auth/use-resend-otp.service';
import { useVerifyOtp } from '@/lib/services/auth/use-verify-otp.service';
import { Button } from '@/lib/ui/button.ui';
import { ROUTES } from '@/lib/constants/routes.constants';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { getRoleHomeRoute, VERIFIED_PARAM } from '@/lib/utils/redirect.utils';

/** Query parameter the registration form uses to pass the email or phone to verify. */
export const OTP_IDENTIFIER_PARAM = 'identifier';

export interface OtpVerifyFormProps {
  defaultIdentifier?: string;
  onVerified?: () => void;
}

export function OtpVerifyForm({ defaultIdentifier = '', onVerified }: OtpVerifyFormProps) {
  const router = useRouter();
  const verifyOtpMutation = useVerifyOtp();
  const resendOtpMutation = useResendOtp();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    setValue,
    formState: { errors, isSubmitting },
  } = useZodForm(verifyOtpSchema, {
    defaultValues: {
      identifier: defaultIdentifier,
      code: '',
    },
  });

  // Prefill the email or phone the user just registered with
  React.useEffect(() => {
    const identifier = new URLSearchParams(window.location.search).get(OTP_IDENTIFIER_PARAM);
    if (identifier && !getValues('identifier')) {
      setValue('identifier', identifier);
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
    const identifier = getValues('identifier');
    if (!identifier || identifier.trim().length < 3) {
      setServerError('Please enter your email or phone number first');
      return;
    }
    try {
      await resendOtpMutation.mutateAsync({ identifier });
      setInfoMessage(`A new 6-digit OTP has been sent to ${identifier}.`);
    } catch (err) {
      setServerError(extractFormErrorMessage(err, 'Failed to resend OTP'));
    }
  };

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <FormAlert variant="error" message={serverError} />
      <FormAlert variant="success" message={infoMessage} />

      <FormTextField
        id="otp-identifier"
        label="Email or Phone Number"
        placeholder="you@example.com or +88017..."
        error={errors.identifier?.message}
        {...register('identifier')}
      />

      <FormTextField
        id="otp-code"
        label="6-Digit Verification Code (OTP)"
        placeholder="123456"
        maxLength={6}
        inputMode="numeric"
        error={errors.code?.message}
        {...register('code')}
      />

      <Button
        type="submit"
        className="w-full"
        disabled={isSubmitting || verifyOtpMutation.isPending}
      >
        {verifyOtpMutation.isPending ? 'Verifying...' : 'Verify & Activate Account'}
      </Button>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        disabled={resendOtpMutation.isPending}
        onClick={() => void handleResend()}
      >
        {resendOtpMutation.isPending ? 'Sending...' : 'Resend OTP'}
      </Button>
    </form>
  );
}

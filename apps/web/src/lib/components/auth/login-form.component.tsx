'use client';

import { loginSchema, type LoginInput } from '@shareplate/validations';
import { AtSign, Clock, Lock } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ApiClientError } from '@/lib/config/api-error.config';
import { RESTRICTED_PARAM } from '@/lib/config/api.config';
import { supabaseBrowserClient } from '@/lib/config/supabase.config';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useLogin } from '@/lib/services/auth/use-login.service';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { getPostLoginRoute, NEXT_PARAM, VERIFIED_PARAM } from '@/lib/utils/redirect.utils';
import {
  AuthDivider,
  AuthHeader,
  AuthSecondaryButton,
  AuthSubmitButton,
  authInputClass,
  authLinkClass,
  PasswordField,
} from './auth-ui.component';

export interface LoginFormProps {
  onSuccess?: (identifier: string) => void;
}

/** Google's multicolour "G", as its sign-in branding guidelines ask for. */
function GoogleIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5">
      <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.63h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.8Z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z" />
      <path fill="#FBBC05" d="M5.29 14.28a7.2 7.2 0 0 1 0-4.56V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.11Z" />
      <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.59 1.8l3.44-3.44A11.94 11.94 0 0 0 12 0 12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z" />
    </svg>
  );
}

export function LoginForm({ onSuccess }: LoginFormProps) {
  const router = useRouter();
  const loginMutation = useLogin();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [lockedMinutes, setLockedMinutes] = React.useState<number | null>(null);
  const [justVerified, setJustVerified] = React.useState(false);
  const [restricted, setRestricted] = React.useState(false);

  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setJustVerified(params.has(VERIFIED_PARAM));
    setRestricted(params.has(RESTRICTED_PARAM));
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useZodForm(loginSchema, {
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const onSubmit = async (values: LoginInput) => {
    setServerError(null);
    setLockedMinutes(null);
    try {
      const { user } = await loginMutation.mutateAsync(values);
      onSuccess?.(values.identifier);
      const next = new URLSearchParams(window.location.search).get(NEXT_PARAM);
      router.replace(getPostLoginRoute(user.role, next));
    } catch (err) {
      if (err instanceof ApiClientError && err.statusCode === 423) {
        const details = err.details as { remainingMinutes?: number } | undefined;
        setLockedMinutes(details?.remainingMinutes ?? 15);
      }
      setServerError(extractFormErrorMessage(err, 'Unable to sign in'));
    }
  };

  const handleGoogleSignIn = async () => {
    setServerError(null);
    let redirectTo: string | undefined;
    if (typeof window !== 'undefined') {
      const next = new URLSearchParams(window.location.search).get(NEXT_PARAM);
      const callbackUrl = new URL(ROUTES.AUTH_CALLBACK, window.location.origin);
      if (next) callbackUrl.searchParams.set(NEXT_PARAM, next);
      redirectTo = callbackUrl.toString();
    }

    const { error } = await supabaseBrowserClient.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo },
    });
    if (error) {
      setServerError(error.message || 'Unable to start Google sign-in');
    }
  };

  const pending = isSubmitting || loginMutation.isPending;

  return (
    <div>
      <AuthHeader
        title="Sign in to Shareplat"
        description="Sign in to keep surplus food moving to the people who need it."
      />

      <AuthSecondaryButton onClick={() => void handleGoogleSignIn()}>
        <GoogleIcon />
        Continue with Google
      </AuthSecondaryButton>

      <AuthDivider label="or sign in with email" />

      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        {lockedMinutes !== null && (
          <div
            role="alert"
            className="flex gap-3 rounded-lg border border-amber-700/15 bg-amber-50 p-4 text-sm text-amber-900"
          >
            <Clock aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <span>
              Account temporarily locked after 5 failed attempts. Please wait {lockedMinutes} minute(s)
              or reset your password.
            </span>
          </div>
        )}

        <FormAlert variant="error" message={serverError} />
        {restricted && !serverError && (
          <FormAlert
            variant="error"
            message="Your account has been restricted by Shareplate moderation. You were signed out. Contact support if you think this is a mistake."
          />
        )}
        {justVerified && !serverError && (
          <FormAlert variant="success" message="Account verified. Sign in to continue." />
        )}

        <FormTextField
          id="login-identifier"
          label="Email or phone number"
          placeholder="you@example.com or +88017..."
          autoComplete="username"
          startIcon={<AtSign />}
          className={authInputClass}
          error={errors.identifier?.message}
          {...register('identifier')}
        />

        <PasswordField
          id="login-password"
          label="Password"
          placeholder="••••••••"
          autoComplete="current-password"
          startIcon={<Lock />}
          labelAction={
            <Link href={ROUTES.FORGOT_PASSWORD} className={`${authLinkClass} text-xs`}>
              Forgot password?
            </Link>
          }
          error={errors.password?.message}
          {...register('password')}
        />

        <AuthSubmitButton loading={loginMutation.isPending} loadingLabel="Signing in..." disabled={pending}>
          Sign in
        </AuthSubmitButton>
      </form>

      <p className="mt-8 text-center text-sm text-stone-600">
        New to Shareplat?{' '}
        <Link href={ROUTES.REGISTER} className={authLinkClass}>
          Create an account
        </Link>
      </p>
    </div>
  );
}

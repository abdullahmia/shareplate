'use client';

import { loginSchema, type LoginInput } from '@shareplate/validations';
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
import { Button } from '@/lib/ui/button.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { getPostLoginRoute, NEXT_PARAM, VERIFIED_PARAM } from '@/lib/utils/redirect.utils';

export interface LoginFormProps {
  onSuccess?: (identifier: string) => void;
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
    await supabaseBrowserClient.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo:
          typeof window !== 'undefined' ? `${window.location.origin}/dashboard` : undefined,
      },
    });
  };

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      {lockedMinutes !== null && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-900"
        >
          Account temporarily locked after 5 failed attempts. Please wait {lockedMinutes} minute(s)
          or reset your password (FR-06).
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
        label="Email or Phone Number"
        placeholder="you@example.com or +88017..."
        autoComplete="username"
        error={errors.identifier?.message}
        {...register('identifier')}
      />

      <FormTextField
        id="login-password"
        type="password"
        label="Password"
        placeholder="••••••••"
        autoComplete="current-password"
        error={errors.password?.message}
        {...register('password')}
      />

      <div className="flex items-center justify-between text-xs">
        <Link
          href={ROUTES.FORGOT_PASSWORD}
          className="font-medium text-emerald-700 hover:underline"
        >
          Forgot password?
        </Link>
        <Link href={ROUTES.REGISTER} className="font-medium text-slate-600 hover:underline">
          Create an account
        </Link>
      </div>

      <Button type="submit" className="w-full" disabled={isSubmitting || loginMutation.isPending}>
        {loginMutation.isPending ? 'Signing in...' : 'Sign In'}
      </Button>

      <div className="relative py-2 text-center text-xs text-slate-400">
        <span className="bg-white px-2">or</span>
      </div>

      <Button
        type="button"
        variant="outline"
        className="w-full"
        onClick={() => void handleGoogleSignIn()}
      >
        Continue with Google
      </Button>
    </form>
  );
}

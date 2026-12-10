'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { supabaseBrowserClient } from '@/lib/config/supabase.config';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGoogleOAuth } from '@/lib/services/auth/use-google-oauth.service';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { getPostLoginRoute, NEXT_PARAM } from '@/lib/utils/redirect.utils';
import { AuthHeader, authLinkClass } from './auth-ui.component';

/**
 * Completes Supabase Google OAuth sign-in by exchanging the Supabase session token
 * with the SharePlate API, storing the session, and redirecting to the user's dashboard (FR-08).
 */
export function GoogleOAuthCallback() {
  const router = useRouter();
  const googleOAuthMutation = useGoogleOAuth();
  const startedRef = React.useRef(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;

    const completeSignIn = async () => {
      const params = new URLSearchParams(window.location.search);
      const oauthError = params.get('error_description') ?? params.get('error');
      if (oauthError) {
        setErrorMessage(oauthError);
        return;
      }

      const { data, error } = await supabaseBrowserClient.auth.getSession();
      if (error || !data.session?.access_token) {
        setErrorMessage(error?.message ?? 'No active Google sign-in session was found.');
        return;
      }

      try {
        const { user } = await googleOAuthMutation.mutateAsync({
          accessToken: data.session.access_token,
          role: 'donor',
          termsAccepted: true,
        });
        const next = params.get(NEXT_PARAM);
        router.replace(getPostLoginRoute(user.role, next));
      } catch (err) {
        setErrorMessage(extractFormErrorMessage(err, 'Unable to complete Google sign-in'));
      }
    };

    void completeSignIn();
  }, [googleOAuthMutation, router]);

  if (errorMessage) {
    return (
      <div>
        <AuthHeader
          title="Google sign-in failed"
          description="We could not finish signing you in with Google."
        />
        <FormAlert variant="error" message={errorMessage} />
        <p className="mt-5 text-center text-sm text-sp-ink-2">
          <Link href={ROUTES.LOGIN} className={authLinkClass}>
            Back to sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <div aria-busy="true" aria-label="Completing Google sign-in">
      <AuthHeader
        title="Signing you in"
        description="Please wait while we finish setting up your session."
      />
      <LoadingSkeleton rows={2} />
    </div>
  );
}

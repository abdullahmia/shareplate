'use client';

import type { AuthenticatedUser } from '@shareplate/common';
import { usePathname, useRouter } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { ApiClientError } from '@/lib/config/api-error.config';
import { apiRequest, RESTRICTED_PARAM, wasSignedOutAsRestricted } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';
import { useSessionStore } from '@/lib/stores/session.store';
import { getLoginRoute } from '@/lib/utils/redirect.utils';
import { resolveRouteAccess } from '@/proxy';

/**
 * Guards signed-in pages: restores the session from the stored access token after a page
 * load, and sends visitors without a valid session to the login page, which returns them
 * here once they sign in (FR-03, FR-04).
 */
export function SessionGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const user = useSessionStore((s) => s.user);
  const setSession = useSessionStore((s) => s.setSession);
  const clearSession = useSessionStore((s) => s.clearSession);
  const [attempt, setAttempt] = React.useState(0);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    if (user) return;

    const signOut = () => {
      clearSession();
      router.replace(
        wasSignedOutAsRestricted() ? `${ROUTES.LOGIN}?${RESTRICTED_PARAM}=1` : getLoginRoute(pathname),
      );
    };

    if (!localStorageService.getItem<string>(STORAGE_KEYS.ACCESS_TOKEN)) {
      signOut();
      return;
    }

    let cancelled = false;
    setFailed(false);
    apiRequest<AuthenticatedUser>(ENDPOINTS.USERS.ME)
      .then((me) => {
        if (!cancelled) setSession(me);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        // An expired or revoked token, or an account that may no longer sign in; a suspended
        // or banned account is told why (FR-46)
        if (error instanceof ApiClientError && [401, 403].includes(error.statusCode)) {
          signOut();
        } else {
          setFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [user, pathname, router, setSession, clearSession, attempt]);

  const routeAccess = user ? resolveRouteAccess(pathname ?? '', user.role) : null;

  React.useEffect(() => {
    if (routeAccess && !routeAccess.allowed && routeAccess.redirectTo) {
      router.replace(routeAccess.redirectTo);
    }
  }, [routeAccess, router]);

  if (user && routeAccess?.allowed) return <>{children}</>;

  if (failed) {
    return (
      <ErrorState
        title="Could not load your session"
        message="Check your connection and try again."
        onRetry={() => setAttempt((n) => n + 1)}
      />
    );
  }

  return (
    <div aria-busy="true" aria-label="Loading your session">
      <LoadingSkeleton rows={4} />
    </div>
  );
}

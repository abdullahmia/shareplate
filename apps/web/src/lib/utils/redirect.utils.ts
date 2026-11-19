import type { UserRole } from '@shareplate/common';
import { ROUTES } from '@/lib/constants/routes.constants';

/** Query parameter that carries the page to return to after signing in. */
export const NEXT_PARAM = 'next';

/** Set on the login URL after an account is verified without being signed in. */
export const VERIFIED_PARAM = 'verified';

export function getRoleHomeRoute(role?: UserRole | null): string {
  if (!role) return ROUTES.LOGIN;
  return ROUTES.DASHBOARD;
}

/**
 * Where to send a user after signing in: the `next` page they were sent away from, if it is a
 * path on this site, otherwise their role home. Absolute and protocol-relative URLs are
 * ignored so the login page cannot be used as an open redirect.
 */
export function getPostLoginRoute(role: UserRole, next?: string | null): string {
  if (next && next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/\\')) {
    return next;
  }
  return getRoleHomeRoute(role);
}

/** Login URL that returns the user to `pathname` once they have signed in. */
export function getLoginRoute(pathname?: string | null): string {
  if (!pathname || pathname === ROUTES.LOGIN) return ROUTES.LOGIN;
  return `${ROUTES.LOGIN}?${NEXT_PARAM}=${encodeURIComponent(pathname)}`;
}

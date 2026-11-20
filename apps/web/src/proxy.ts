import type { UserRole } from '@shareplate/common';
import { NextResponse, type NextRequest } from 'next/server';
import { ROUTES } from '@/lib/constants/routes.constants';

const ADMIN_PREFIX = '/admin';
const DONOR_ONLY_PREFIXES = ['/listings/new'];
/** `/listings` (My Listings) and `/listings/:id/edit`; listing details are open to all roles. */
const DONOR_ONLY_PATTERNS = [/^\/listings\/?$/, /^\/listings\/[^/]+\/edit\/?$/];
const RECIPIENT_ONLY_PREFIXES = ['/discover'];

/**
 * Evaluates whether a given pathname is permitted for the user's role (FR-04).
 */
export function resolveRouteAccess(
  pathname: string,
  role?: UserRole | null,
): { allowed: boolean; redirectTo?: string } {
  if (pathname.startsWith(ADMIN_PREFIX)) {
    if (!role) return { allowed: false, redirectTo: ROUTES.LOGIN };
    if (role !== 'admin') return { allowed: false, redirectTo: ROUTES.DASHBOARD };
  }

  if (
    DONOR_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    DONOR_ONLY_PATTERNS.some((pattern) => pattern.test(pathname))
  ) {
    if (role && role !== 'donor' && role !== 'admin') {
      return { allowed: false, redirectTo: ROUTES.DASHBOARD };
    }
  }

  if (RECIPIENT_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (role && role !== 'recipient' && role !== 'admin') {
      return { allowed: false, redirectTo: ROUTES.DASHBOARD };
    }
  }

  return { allowed: true };
}

/**
 * Next.js route proxy enforcing RBAC route boundaries (FR-04, UI-2).
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const roleCookie = request.cookies.get('shareplate_role')?.value as UserRole | undefined;
  const access = resolveRouteAccess(pathname, roleCookie);

  if (!access.allowed && access.redirectTo) {
    return NextResponse.redirect(new URL(access.redirectTo, request.url));
  }

  const response = NextResponse.next();
  response.headers.set('x-shareplate-pathname', pathname);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

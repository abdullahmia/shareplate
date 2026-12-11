import type { UserRole } from '@shareplate/common';
import { NextResponse, type NextRequest } from 'next/server';
import { ROUTES } from '@/lib/constants/routes.constants';

const ADMIN_PREFIX = '/admin';
const DONOR_ONLY_PREFIXES = ['/listings/new'];
/** `/listings` (My Listings) is donor-only; `/listings/:id/edit` is donor or admin; listing details are open to all roles. */
const DONOR_ONLY_EXACT_PATTERNS = [/^\/listings\/?$/];
const DONOR_OR_ADMIN_PATTERNS = [/^\/listings\/[^/]+\/edit\/?$/];
const RECIPIENT_ONLY_PREFIXES = ['/discover'];
const NON_ADMIN_PREFIXES = ['/impact', '/reports'];
const NON_ADMIN_EXACT_PATTERNS = [/^\/claims\/?$/];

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
    DONOR_ONLY_EXACT_PATTERNS.some((pattern) => pattern.test(pathname))
  ) {
    if (role && role !== 'donor') {
      return { allowed: false, redirectTo: ROUTES.DASHBOARD };
    }
  }

  if (DONOR_OR_ADMIN_PATTERNS.some((pattern) => pattern.test(pathname))) {
    if (role && role !== 'donor' && role !== 'admin') {
      return { allowed: false, redirectTo: ROUTES.DASHBOARD };
    }
  }

  if (RECIPIENT_ONLY_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    if (role && role !== 'recipient') {
      return { allowed: false, redirectTo: ROUTES.DASHBOARD };
    }
  }

  if (
    NON_ADMIN_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`)) ||
    NON_ADMIN_EXACT_PATTERNS.some((pattern) => pattern.test(pathname))
  ) {
    if (role === 'admin') {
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

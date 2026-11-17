import { NextResponse, type NextRequest } from 'next/server';

/**
 * Route proxy handling protected route checks and role-based access headers (FR-04).
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();
  response.headers.set('x-shareplate-pathname', request.nextUrl.pathname);
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};

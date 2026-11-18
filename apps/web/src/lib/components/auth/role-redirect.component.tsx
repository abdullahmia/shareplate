'use client';

import { useRouter } from 'next/navigation';
import * as React from 'react';
import { useSessionStore } from '@/lib/stores/session.store';
import { getRoleHomeRoute } from '@/lib/utils/redirect.utils';

export function RoleRedirect() {
  const router = useRouter();
  const user = useSessionStore((s) => s.user);

  React.useEffect(() => {
    router.replace(getRoleHomeRoute(user?.role));
  }, [router, user?.role]);

  return null;
}

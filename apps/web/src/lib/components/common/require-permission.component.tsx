'use client';

import type { UserRole } from '@shareplate/common';
import * as React from 'react';
import { useSessionStore } from '@/lib/stores/session.store';

export interface RequirePermissionProps {
  roles: UserRole[];
  children: React.ReactNode;
}

export function RequirePermission({ roles, children }: RequirePermissionProps) {
  const user = useSessionStore((s) => s.user);
  if (user && !roles.includes(user.role)) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900"
      >
        You do not have permission to view this section.
      </div>
    );
  }
  return <>{children}</>;
}

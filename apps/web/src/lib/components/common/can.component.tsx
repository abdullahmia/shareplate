'use client';

import type { UserRole } from '@shareplate/common';
import * as React from 'react';
import { useSessionStore } from '@/lib/stores/session.store';

export interface CanProps {
  roles: UserRole[];
  children: React.ReactNode;
  fallback?: React.ReactNode;
}

export function Can({ roles, children, fallback = null }: CanProps) {
  const user = useSessionStore((s) => s.user);
  if (!user || !roles.includes(user.role)) {
    return <>{fallback}</>;
  }
  return <>{children}</>;
}

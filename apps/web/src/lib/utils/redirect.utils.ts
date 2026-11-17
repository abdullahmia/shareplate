import type { UserRole } from '@shareplate/common';
import { ROUTES } from '@/lib/constants/routes.constants';

export function getRoleHomeRoute(role?: UserRole | null): string {
  if (!role) return ROUTES.LOGIN;
  return ROUTES.DASHBOARD;
}

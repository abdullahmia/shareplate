import type { UserRole } from '@shareplate/common';
import { ROUTES } from '@/lib/constants/routes.constants';
import type { AppNotification } from '@/lib/types/notifications.types';

/** Where clicking a notification takes the user (FR-37). */
export function notificationHref(
  notification: Pick<AppNotification, 'referenceType' | 'referenceId'> &
    Partial<Pick<AppNotification, 'eventType'>>,
  role?: UserRole | null,
): string {
  const { referenceType, referenceId } = notification;
  if (referenceId && referenceType === 'claim') return ROUTES.CLAIM_DETAIL(referenceId);
  if (referenceId && referenceType === 'listing') return ROUTES.LISTING_DETAIL(referenceId);
  if (referenceId && referenceType === 'organization') {
    return role === 'admin' ? ROUTES.ADMIN.VERIFICATION_DETAIL(referenceId) : ROUTES.VERIFICATION;
  }
  // A moderation notice is about the user, not a report they filed
  if (referenceType === 'report' && notification.eventType === 'moderation_warning') return ROUTES.NOTIFICATIONS;
  if (referenceType === 'report') return role === 'admin' && referenceId ? ROUTES.ADMIN.REPORT_DETAIL(referenceId) : ROUTES.MY_REPORTS;
  return ROUTES.NOTIFICATIONS;
}

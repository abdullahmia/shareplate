import type { NavItem } from '@/lib/types/nav.types';
import { ROUTES } from './routes.constants';

export const NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    href: ROUTES.DASHBOARD,
    roles: ['donor', 'recipient', 'admin'],
  },
  {
    key: 'postFood',
    href: ROUTES.NEW_LISTING,
    roles: ['donor'],
  },
  {
    key: 'myListings',
    href: ROUTES.LISTINGS,
    roles: ['donor'],
  },
  {
    key: 'discover',
    href: ROUTES.DISCOVER,
    roles: ['recipient'],
  },
  {
    key: 'myClaims',
    href: ROUTES.CLAIMS,
    roles: ['donor', 'recipient'],
  },
  {
    key: 'verification',
    href: ROUTES.VERIFICATION,
    roles: ['donor', 'recipient'],
  },
  {
    key: 'impact',
    href: ROUTES.IMPACT,
    roles: ['donor', 'recipient'],
  },
  {
    key: 'adminVerifications',
    href: ROUTES.ADMIN.VERIFICATIONS,
    roles: ['admin'],
  },
  {
    key: 'adminReports',
    href: ROUTES.ADMIN.REPORTS,
    roles: ['admin'],
  },
  {
    key: 'adminUsers',
    href: ROUTES.ADMIN.USERS,
    roles: ['admin'],
  },
  {
    key: 'adminListings',
    href: ROUTES.ADMIN.LISTINGS,
    roles: ['admin'],
  },
  {
    key: 'adminReferenceData',
    href: ROUTES.ADMIN.REFERENCE_DATA,
    roles: ['admin'],
  },
  {
    key: 'adminAuditLogs',
    href: ROUTES.ADMIN.AUDIT_LOGS,
    roles: ['admin'],
  },
  {
    key: 'myReports',
    href: ROUTES.MY_REPORTS,
    roles: ['donor', 'recipient'],
  },
  {
    key: 'notifications',
    href: ROUTES.NOTIFICATIONS,
    roles: ['donor', 'recipient', 'admin'],
  },
  {
    key: 'notificationSettings',
    href: ROUTES.NOTIFICATION_SETTINGS,
    roles: ['donor', 'recipient', 'admin'],
  },
  {
    key: 'profile',
    href: ROUTES.PROFILE,
    roles: ['donor', 'recipient', 'admin'],
  },
];

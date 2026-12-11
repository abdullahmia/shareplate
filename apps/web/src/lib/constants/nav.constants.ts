import {
  BadgeCheck,
  Bell,
  ClipboardList,
  Compass,
  Database,
  Flag,
  LayoutDashboard,
  Leaf,
  Package,
  ScrollText,
  ShieldCheck,
  SlidersHorizontal,
  SquarePlus,
  UserRound,
  Users,
} from 'lucide-react';
import type { NavItem, NavSection, NavTranslationKey } from '@/lib/types/nav.types';
import { ROUTES } from './routes.constants';

export const NAV_ITEMS: NavItem[] = [
  { key: 'dashboard', href: ROUTES.DASHBOARD, roles: ['donor', 'recipient', 'admin'], icon: LayoutDashboard, section: 'main' },
  { key: 'postFood', href: ROUTES.NEW_LISTING, roles: ['donor'], icon: SquarePlus, section: 'main', requiresVerifiedDonor: true },
  { key: 'myListings', href: ROUTES.LISTINGS, roles: ['donor'], icon: Package, section: 'main' },
  { key: 'discover', href: ROUTES.DISCOVER, roles: ['recipient'], icon: Compass, section: 'main' },
  { key: 'myClaims', href: ROUTES.CLAIMS, roles: ['donor', 'recipient'], icon: ClipboardList, section: 'main' },
  { key: 'impact', href: ROUTES.IMPACT, roles: ['donor', 'recipient'], icon: Leaf, section: 'main' },
  { key: 'adminVerifications', href: ROUTES.ADMIN.VERIFICATIONS, roles: ['admin'], icon: ShieldCheck, section: 'moderation' },
  { key: 'adminReports', href: ROUTES.ADMIN.REPORTS, roles: ['admin'], icon: Flag, section: 'moderation' },
  { key: 'adminListings', href: ROUTES.ADMIN.LISTINGS, roles: ['admin'], icon: Package, section: 'moderation' },
  { key: 'adminUsers', href: ROUTES.ADMIN.USERS, roles: ['admin'], icon: Users, section: 'moderation' },
  { key: 'adminReferenceData', href: ROUTES.ADMIN.REFERENCE_DATA, roles: ['admin'], icon: Database, section: 'platform' },
  { key: 'adminAuditLogs', href: ROUTES.ADMIN.AUDIT_LOGS, roles: ['admin'], icon: ScrollText, section: 'platform' },
  { key: 'verification', href: ROUTES.VERIFICATION, roles: ['donor', 'recipient'], icon: BadgeCheck, section: 'account' },
  { key: 'notifications', href: ROUTES.NOTIFICATIONS, roles: ['donor', 'recipient', 'admin'], icon: Bell, section: 'account' },
  { key: 'myReports', href: ROUTES.MY_REPORTS, roles: ['donor', 'recipient'], icon: Flag, section: 'account' },
  { key: 'notificationSettings', href: ROUTES.NOTIFICATION_SETTINGS, roles: ['donor', 'recipient', 'admin'], icon: SlidersHorizontal, section: 'account' },
  { key: 'profile', href: ROUTES.PROFILE, roles: ['donor', 'recipient', 'admin'], icon: UserRound, section: 'account' },
];

export const NAV_SECTIONS: { section: NavSection; labelKey?: NavTranslationKey }[] = [
  { section: 'main' },
  { section: 'moderation', labelKey: 'sectionModeration' },
  { section: 'platform', labelKey: 'sectionPlatform' },
  { section: 'account', labelKey: 'sectionAccount' },
];

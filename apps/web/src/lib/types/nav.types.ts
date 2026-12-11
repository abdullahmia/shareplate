import type { UserRole } from '@shareplate/common';
import type { LucideIcon } from 'lucide-react';
import type enMessages from '@/messages/en.json';

export type NavTranslationKey = keyof typeof enMessages.nav;

/** Sidebar groups, in display order. `main` has no heading. */
export type NavSection = 'main' | 'moderation' | 'platform' | 'account';

export interface NavItem {
  key: NavTranslationKey;
  href: string;
  roles: UserRole[];
  icon: LucideIcon;
  section: NavSection;
  /** Only shown to donors whose organization has been approved by an administrator. */
  requiresVerifiedDonor?: boolean;
}

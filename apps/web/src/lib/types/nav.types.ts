import type { UserRole } from '@shareplate/common';
import type enMessages from '@/messages/en.json';

export type NavTranslationKey = keyof typeof enMessages.nav;

export interface NavItem {
  key: NavTranslationKey;
  href: string;
  roles: UserRole[];
}

import type { UserRole } from '@shareplate/common';

export const ROLES: Record<Uppercase<UserRole>, UserRole> = {
  DONOR: 'donor',
  RECIPIENT: 'recipient',
  ADMIN: 'admin',
} as const;

export const ROLE_LABELS: Record<UserRole, { en: string; bn: string }> = {
  donor: { en: 'Donor', bn: 'দাতা' },
  recipient: { en: 'Recipient organization', bn: 'গ্রহণকারী সংস্থা' },
  admin: { en: 'Administrator', bn: 'অ্যাডমিনিস্ট্রেটর' },
};

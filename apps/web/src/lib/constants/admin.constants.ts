import type {
  AuditLogAction,
  AuditTargetType,
  ReferenceDataType,
  UserStatus,
} from '@shareplate/common';
import type { BadgeProps } from '@/lib/ui/badge.ui';

type Variant = NonNullable<BadgeProps['variant']>;

export const USER_STATUS_META: Record<UserStatus, { label: string; variant: Variant }> = {
  pending_verification: { label: 'Pending verification', variant: 'warning' },
  active: { label: 'Active', variant: 'success' },
  suspended: { label: 'Suspended', variant: 'danger' },
  banned: { label: 'Banned', variant: 'danger' },
  deactivated: { label: 'Deactivated', variant: 'neutral' },
};

/** Audit actions as admins read them (FR-56). */
export const AUDIT_ACTION_META: Record<AuditLogAction, { label: string; variant: Variant }> = {
  'org.verify.approve': { label: 'Organization approved', variant: 'success' },
  'org.verify.reject': { label: 'Organization rejected', variant: 'danger' },
  'org.verify.request_info': { label: 'More info requested', variant: 'warning' },
  'user.suspend': { label: 'User suspended', variant: 'danger' },
  'user.ban': { label: 'User banned', variant: 'danger' },
  'user.reactivate': { label: 'User reactivated', variant: 'success' },
  'listing.update': { label: 'Listing edited', variant: 'default' },
  'listing.remove': { label: 'Listing removed', variant: 'danger' },
  'report.resolve': { label: 'Report resolved', variant: 'success' },
  'report.dismiss': { label: 'Report dismissed', variant: 'neutral' },
  'refdata.create': { label: 'Reference item added', variant: 'default' },
  'refdata.update': { label: 'Reference item changed', variant: 'default' },
};

/** Label for any action, including ones recorded before this list existed. */
export function auditActionMeta(action: string): { label: string; variant: Variant } {
  return AUDIT_ACTION_META[action as AuditLogAction] ?? { label: action, variant: 'neutral' };
}

export const AUDIT_TARGET_LABELS: Record<AuditTargetType, string> = {
  user: 'User',
  organization: 'Organization',
  listing: 'Listing',
  claim: 'Claim',
  report: 'Report',
  reference_data: 'Reference data',
};

export const REFERENCE_TYPE_META: Record<ReferenceDataType, { label: string; singular: string }> = {
  categories: { label: 'Food Categories', singular: 'food category' },
  allergens: { label: 'Allergen Tags', singular: 'allergen tag' },
  units: { label: 'Units & Meal Conversion', singular: 'unit' },
  areas: { label: 'Areas', singular: 'area' },
};

import type { ReportCategory, ReportStatus, ResolutionAction } from '@shareplate/common';

export const REPORT_CATEGORY_LABELS: Record<ReportCategory, string> = {
  food_safety_or_quality: 'Food quality or safety problem',
  no_show: 'No-show at pickup',
  misconduct: 'Misconduct',
  inappropriate_listing: 'Inappropriate listing',
  fake_organization: 'Fake organization',
  other: 'Something else',
};

export const REPORT_STATUS_META: Record<
  ReportStatus,
  { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'neutral' }
> = {
  open: { label: 'Open', variant: 'warning' },
  under_review: { label: 'Under review', variant: 'default' },
  resolved: { label: 'Resolved', variant: 'success' },
  dismissed: { label: 'Dismissed', variant: 'neutral' },
};

export const RESOLUTION_ACTION_LABELS: Record<ResolutionAction, string> = {
  none: 'No action',
  warning: 'Issue official warning',
  listing_removed: 'Remove listing',
  user_suspended: 'Suspend user',
  user_banned: 'Ban user',
};

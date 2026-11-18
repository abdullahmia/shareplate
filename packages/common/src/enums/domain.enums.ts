export const USER_ROLES = ['donor', 'recipient', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const USER_STATUSES = [
  'pending_verification',
  'active',
  'suspended',
  'banned',
  'deactivated',
] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const DONOR_TYPES = [
  'individual',
  'restaurant',
  'hotel',
  'caterer',
  'grocery',
  'event',
  'company',
] as const;
export type DonorType = (typeof DONOR_TYPES)[number];

export const RECIPIENT_ORGANIZATION_TYPES = [
  'ngo',
  'charity',
  'orphanage',
  'shelter',
  'community_kitchen',
] as const;

export const DONOR_ORGANIZATION_TYPES = [
  'restaurant',
  'hotel',
  'caterer',
  'grocery',
  'company',
] as const;

export const ORGANIZATION_TYPES = [
  ...RECIPIENT_ORGANIZATION_TYPES,
  ...DONOR_ORGANIZATION_TYPES,
] as const;
export type OrganizationType = (typeof ORGANIZATION_TYPES)[number];

export const ORGANIZATION_ROLES = ['recipient', 'donor'] as const;
export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const ORGANIZATION_DOCUMENT_TYPES = [
  'registration_certificate',
  'tax_id',
  'trade_license',
  'authorization_letter',
  'other',
] as const;
export type OrganizationDocumentType = (typeof ORGANIZATION_DOCUMENT_TYPES)[number];

export const VERIFICATION_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'info_requested',
] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

export const VERIFICATION_DECISIONS = ['approved', 'rejected', 'info_requested'] as const;
export type VerificationDecision = (typeof VERIFICATION_DECISIONS)[number];

export const LISTING_STATUSES = [
  'listed',
  'paused',
  'fully_claimed',
  'expired',
  'cancelled',
  'closed',
] as const;
export type ListingStatus = (typeof LISTING_STATUSES)[number];

export const CLAIM_STATUSES = [
  'claimed',
  'accepted',
  'declined',
  'collected',
  'closed',
  'cancelled',
  'expired',
] as const;
export type ClaimStatus = (typeof CLAIM_STATUSES)[number];

export const SUPPORTED_LOCALES = ['en', 'bn'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const REPORT_CATEGORIES = [
  'food_safety_or_quality',
  'no_show',
  'misconduct',
  'inappropriate_listing',
  'fake_organization',
  'other',
] as const;
export type ReportCategory = (typeof REPORT_CATEGORIES)[number];

export const REPORT_STATUSES = ['open', 'under_review', 'resolved', 'dismissed'] as const;
export type ReportStatus = (typeof REPORT_STATUSES)[number];

export const RESOLUTION_ACTIONS = [
  'none',
  'warning',
  'listing_removed',
  'user_suspended',
  'user_banned',
] as const;
export type ResolutionAction = (typeof RESOLUTION_ACTIONS)[number];

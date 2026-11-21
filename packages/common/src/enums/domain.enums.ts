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

/** Statuses in which a Donor may still edit, pause or cancel a listing (FR-18). */
export const LISTING_EDITABLE_STATUSES = ['listed', 'paused', 'fully_claimed'] as const;

/** Donor "My Listings" tabs (UI-2, FR-18); `all` feeds the "Repeat from past listing" picker. */
export const MY_LISTING_TABS = ['active', 'paused', 'completed', 'inactive', 'all'] as const;
export type MyListingTab = (typeof MY_LISTING_TABS)[number];

export const MY_LISTING_TAB_STATUSES: Record<MyListingTab, readonly ListingStatus[]> = {
  active: ['listed', 'fully_claimed'],
  paused: ['paused'],
  completed: ['closed'],
  inactive: ['expired', 'cancelled'],
  all: LISTING_STATUSES,
};

/** Dietary tags a Donor can attach to a listing (FR-16). Allergens are reference data. */
export const DIETARY_TAGS = ['halal', 'vegetarian', 'vegan', 'dairy-free'] as const;
export type DietaryTag = (typeof DIETARY_TAGS)[number];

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

/** Every in-app notification event (FR-37); mirrors `notifications_event_type_check`. */
export const NOTIFICATION_EVENT_TYPES = [
  'verification_decision',
  'claim_received',
  'claim_accepted',
  'claim_declined',
  'claim_cancelled',
  'listing_expired',
  'pickup_reminder_1h',
  'pickup_updated',
  'handover_completed',
  'new_message',
  'search_alert_match',
  'moderation_warning',
  'report_resolved',
] as const;
export type NotificationEventType = (typeof NOTIFICATION_EVENT_TYPES)[number];

/** Delivery channels a user can choose per event (FR-42). In-app is always on (FR-37). */
export const NOTIFICATION_CHANNELS = ['in_app', 'email', 'sms', 'web_push'] as const;
export type NotificationChannel = (typeof NOTIFICATION_CHANNELS)[number];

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

export const REPORT_TARGET_TYPES = ['user', 'listing', 'claim'] as const;
export type ReportTargetType = (typeof REPORT_TARGET_TYPES)[number];

/**
 * What each report category may be filed against (FR-44, FR-45): a food problem concerns a
 * listing or a claim, an inappropriate listing a listing, a fake organization a user.
 */
export const REPORT_CATEGORY_TARGETS: Record<ReportCategory, readonly ReportTargetType[]> = {
  food_safety_or_quality: ['listing', 'claim'],
  no_show: ['claim', 'user'],
  misconduct: ['user', 'listing', 'claim'],
  inappropriate_listing: ['listing'],
  fake_organization: ['user'],
  other: ['user', 'listing', 'claim'],
};

/** Administrator-managed reference lists (FR-57, NFR-19), as named in the admin API path. */
export const REFERENCE_DATA_TYPES = ['categories', 'allergens', 'units', 'areas'] as const;
export type ReferenceDataType = (typeof REFERENCE_DATA_TYPES)[number];

/** What an audit log entry is about (FR-56). */
export const AUDIT_TARGET_TYPES = [
  'user',
  'organization',
  'listing',
  'claim',
  'report',
  'reference_data',
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

/** Audited administrator actions (FR-56, NFR-20). */
export const AUDIT_LOG_ACTIONS = [
  'org.verify.approve',
  'org.verify.reject',
  'org.verify.request_info',
  'user.suspend',
  'user.ban',
  'user.reactivate',
  'listing.update',
  'listing.remove',
  'report.resolve',
  'report.dismiss',
  'refdata.create',
  'refdata.update',
] as const;
export type AuditLogAction = (typeof AUDIT_LOG_ACTIONS)[number];

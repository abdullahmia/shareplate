import type { NotificationEventType } from '../enums/domain.enums';

/**
 * File Upload Constraints (NFR-10)
 */
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_LISTING_PHOTOS = 5;
export const MAX_REPORT_EVIDENCE_PHOTOS = 5;

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export const ALLOWED_DOCUMENT_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

/**
 * Organization Verification (FR-10, NFR-12)
 */
export const VERIFICATION_DOC_SIGNED_URL_TTL_SECONDS = 15 * 60;

/**
 * Food Listings (FR-14 to FR-21)
 */
export const RECURRING_LISTING_DEFAULT_TIMEZONE = 'Asia/Dhaka';

/**
 * Security & Session Constraints (FR-06, NFR-09)
 */
export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const ACCOUNT_LOCKOUT_MINUTES = 15;
export const INACTIVITY_LOGOUT_MINUTES = 30;
export const INACTIVITY_LOGOUT_MS = INACTIVITY_LOGOUT_MINUTES * 60 * 1000;
export const CLAIM_CHAT_POST_CLOSURE_HOURS = 24;

/**
 * Storage Buckets (Section 4.2)
 */
export const STORAGE_BUCKETS = {
  LISTING_PHOTOS: 'listing-photos',
  VERIFICATION_DOCS: 'verification-docs',
  REPORT_EVIDENCE: 'report-evidence',
} as const;

/**
 * Standardized API Error Codes
 */
export const ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  ACCOUNT_LOCKED: 'ACCOUNT_LOCKED',
  RECIPIENT_NOT_VERIFIED: 'RECIPIENT_NOT_VERIFIED',
  DONOR_NOT_VERIFIED: 'DONOR_NOT_VERIFIED',
  INSUFFICIENT_REMAINING_QUANTITY: 'INSUFFICIENT_REMAINING_QUANTITY',
  LISTING_NOT_AVAILABLE: 'LISTING_NOT_AVAILABLE',
  LISTING_NOT_EDITABLE: 'LISTING_NOT_EDITABLE',
  INVALID_HANDOVER_CODE: 'INVALID_HANDOVER_CODE',
  HANDOVER_CODE_ALREADY_USED: 'HANDOVER_CODE_ALREADY_USED',
  CHAT_WINDOW_EXPIRED: 'CHAT_WINDOW_EXPIRED',
  FILE_TOO_LARGE: 'FILE_TOO_LARGE',
  UNSUPPORTED_FILE_TYPE: 'UNSUPPORTED_FILE_TYPE',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMIT_EXCEEDED: 'RATE_LIMIT_EXCEEDED',
  /** The account is suspended, banned or deactivated; clients should sign the user out. */
  ACCOUNT_RESTRICTED: 'ACCOUNT_RESTRICTED',
  INTERNAL_SERVER_ERROR: 'INTERNAL_SERVER_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES];

/**
 * Claims & Handover (FR-24 to FR-27, FR-34)
 */
export const HANDOVER_CODE_LENGTH = 6;
/** Grace before the pickup window opens in which a collector may already be expected. */
export const CLAIM_ARRIVAL_EARLY_GRACE_MINUTES = 15;
/** Wrong handover codes allowed per claim before confirmation is locked (Spec 06 §7). */
export const MAX_HANDOVER_CODE_ATTEMPTS = 5;
/** How long after the pickup window closes an accepted claim is cancelled as missed (Sec 7.2). */
export const MISSED_PICKUP_GRACE_MINUTES = 30;
/** Most saved search alerts a Recipient may keep active (FR-28). */
export const MAX_SEARCH_ALERTS_PER_RECIPIENT = 10;

/**
 * Notifications & Messaging (FR-37 to FR-42)
 */
/** Email is on by default for the key events of FR-38; users can change it (FR-42). */
export const DEFAULT_EMAIL_EVENTS: readonly NotificationEventType[] = [
  'verification_decision',
  'claim_received',
  'claim_accepted',
  'handover_completed',
  'moderation_warning',
];
/** SMS is only sent for time-critical events (FR-39), and on by default for them. */
export const SMS_ELIGIBLE_EVENTS: readonly NotificationEventType[] = [
  'claim_accepted',
  'pickup_reminder_1h',
];
/** Remind both parties this long before the pickup window opens (FR-40). */
export const PICKUP_REMINDER_LEAD_MINUTES = 60;
/** Claim chat stays open this long after the handover closes (FR-41). */
export const CHAT_WINDOW_HOURS_AFTER_CLOSE = 24;
/** Claim messages are deleted this long after the claim ends (Sec 6.3). */
export const MESSAGE_RETENTION_DAYS = 90;
/** Longest chat message (FR-41). */
export const MAX_MESSAGE_LENGTH = 2000;

/**
 * Ratings, Reports & Moderation (FR-43 to FR-47)
 */
/** How long an admin's signed link to report evidence stays valid. */
export const REPORT_EVIDENCE_SIGNED_URL_TTL_SECONDS = 600;
/** Reports a user may file per hour, against spam (FR-45). */
export const MAX_REPORTS_PER_HOUR = 10;

/**
 * Impact Tracking (FR-49 to FR-52)
 */
export const IMPACT_TIMEZONE = 'Asia/Dhaka';
export const PUBLIC_IMPACT_CACHE_TTL_SECONDS = 5 * 60;
/** Months shown in the personal impact chart when no date range is chosen. */
export const IMPACT_DEFAULT_CHART_MONTHS = 12;
/** Longest period one donation summary PDF may cover. */
export const MAX_IMPACT_RECEIPT_DAYS = 366;

/**
 * Administration Console (FR-53 to FR-57)
 */
/** Target average time from posting a listing to its first claim (SRS Sec 1.3, FR-55). */
export const TIME_TO_CLAIM_TARGET_MINUTES = 30;
/** Days the analytics dashboard covers when no range is chosen. */
export const ADMIN_ANALYTICS_DEFAULT_DAYS = 30;
/** Longest period one analytics query may cover. */
export const MAX_ADMIN_ANALYTICS_DAYS = 366;
/** Up to this many days the analytics series is daily; longer ranges are weekly. */
export const ADMIN_ANALYTICS_DAILY_MAX_DAYS = 62;

/**
 * Content & Public Pages (FR-58)
 */
/** Field length limits of a public contact inquiry; mirrored by `public.contact_inquiries`. */
export const CONTACT_INQUIRY_LIMITS = {
  NAME: { MIN: 2, MAX: 100 },
  EMAIL_MAX: 254,
  PHONE_MAX: 20,
  SUBJECT: { MIN: 3, MAX: 200 },
  MESSAGE: { MIN: 10, MAX: 2000 },
} as const;
/** Contact form submissions allowed per IP address per window (FR-58, NFR-11). */
export const CONTACT_RATE_LIMIT = { LIMIT: 3, TTL_MS: 15 * 60 * 1000 } as const;

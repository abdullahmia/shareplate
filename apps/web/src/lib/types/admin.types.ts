import type {
  AuditTargetType,
  ListingStatus,
  ReferenceDataType,
  UserRole,
  UserStatus,
  VerificationStatus,
} from '@shareplate/common';

export interface Paginated<T> {
  items: T[];
  meta: { page: number; limit: number; totalItems: number; totalPages: number };
}

/** `GET /admin/analytics` (FR-55). */
export interface AdminAnalytics {
  range: { from: string; to: string; areaId: string | null; areaName: string | null; bucket: 'day' | 'week' };
  totalListings: number;
  totalClaims: number;
  completedHandovers: number;
  expiredListings: number;
  completionRatePct: number;
  listingsClaimed: number;
  avgTimeToClaimMinutes: number | null;
  timeToClaimTargetMinutes: number;
  claimedWithinTargetPct: number;
  activeDonors: number;
  activeRecipients: number;
  activeUsers: number;
  totalMealsShared: number;
  totalKgSaved: number;
  series: { period: string; listings: number; claims: number; completedHandovers: number; meals: number }[];
  queues: { pendingVerifications: number; openReports: number; priorityReports: number };
}

export interface AnalyticsFilters {
  from?: string;
  to?: string;
  areaId?: string;
}

/** A row in the user directory (FR-53). */
export interface AdminUser {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  donorType: string | null;
  status: UserStatus;
  anonymized: boolean;
  createdAt: string;
  organizationName: string | null;
  organizationStatus: VerificationStatus | null;
  openReports: number;
}

export interface AdminUserDetail extends AdminUser {
  language: string;
  lockedUntil: string | null;
  deletionRequestedAt: string | null;
  organization: {
    id: string;
    name: string;
    role: string;
    type: string;
    registrationNumber: string;
    verificationStatus: VerificationStatus;
    areaName: string | null;
  } | null;
  stats: {
    listingsTotal: number;
    listingsActive: number;
    claimsTotal: number;
    claimsOpen: number;
    completedHandovers: number;
    averageRating: number | null;
    ratingCount: number;
    reportsFiled: number;
    reportsAgainst: number;
  };
  recentReports: { id: string; category: string; status: string; reporterName: string; createdAt: string }[];
  recentActions: { id: string; action: string; reason: string | null; actorName: string; createdAt: string }[];
}

export interface AdminUserFilters {
  q?: string;
  role?: UserRole;
  status?: UserStatus;
  page: number;
  limit: number;
}

/** A row in the listing moderation table (FR-54). */
export interface AdminListing {
  id: string;
  title: string;
  status: ListingStatus;
  donor: { id: string; name: string; status: UserStatus };
  categoryName: string;
  area: { id: string; nameEn: string };
  quantity: number;
  remainingQuantity: number;
  unitName: string;
  expiresAt: string;
  createdAt: string;
  openClaims: number;
  completedClaims: number;
  openReports: number;
}

export interface AdminListingFilters {
  q?: string;
  status?: ListingStatus;
  areaId?: string;
  categoryId?: string;
  page: number;
  limit: number;
}

/** An audit log entry (FR-56). */
export interface AuditLogEntry {
  id: string;
  actor: { id: string; name: string; email: string | null };
  action: string;
  targetType: AuditTargetType;
  targetId: string;
  targetLabel: string | null;
  reason: string | null;
  metadata: Record<string, unknown> & {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    type?: ReferenceDataType;
  };
  ipAddress: string | null;
  createdAt: string;
}

export interface AuditLogFilters {
  actorId?: string;
  action?: string;
  targetType?: AuditTargetType;
  targetId?: string;
  from?: string;
  to?: string;
  page: number;
  limit: number;
}

/** Reference data as the admin editor sees it, inactive items included (FR-57). */
interface ReferenceItemBase {
  id: string;
  nameEn: string;
  nameBn: string;
  isActive: boolean;
  usageCount: number;
  createdAt: string;
}
export interface AdminCategory extends ReferenceItemBase {
  slug: string;
  icon: string | null;
  sortOrder: number;
}
export interface AdminAllergen extends ReferenceItemBase {
  slug: string;
}
export interface AdminUnit extends ReferenceItemBase {
  code: string;
  mealsPerUnit: number;
  kgPerUnit: number;
  updatedAt: string;
}
export interface AdminArea extends ReferenceItemBase {
  slug: string;
  city: string;
  lat: number;
  lng: number;
}
export interface AdminReferenceData {
  categories: AdminCategory[];
  allergens: AdminAllergen[];
  units: AdminUnit[];
  areas: AdminArea[];
}
export type AdminReferenceItem = AdminCategory | AdminAllergen | AdminUnit | AdminArea;

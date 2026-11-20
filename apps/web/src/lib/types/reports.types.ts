import type {
  PaginationMeta,
  ReportCategory,
  ReportStatus,
  ReportTargetType,
  ResolutionAction,
  UserRole,
  UserStatus,
} from '@shareplate/common';
import type { ProfileStats } from './listings.types';

/** `GET /users/:id/public-profile` (FR-47). */
export interface PublicProfile {
  id: string;
  name: string;
  role: UserRole;
  donorType: string | null;
  available: boolean;
  memberSince: string;
  organization: { name: string; type: string | null; verified: boolean } | null;
  stats: ProfileStats;
  recentRatings: { score: number; comment: string | null; createdAt: string; raterName: string }[];
}

export interface ReportTarget {
  type: ReportTargetType;
  id: string;
  /** What the dialog says is being reported, e.g. the listing title. */
  label: string;
}

/** A report as its reporter sees it. */
export interface MyReport {
  id: string;
  targetType: ReportTargetType;
  targetId: string | null;
  targetLabel: string | null;
  category: ReportCategory;
  description: string;
  evidenceCount: number;
  status: ReportStatus;
  actionTaken: boolean;
  reviewedAt: string | null;
  createdAt: string;
}

export interface AdminReport {
  id: string;
  targetType: ReportTargetType;
  targetLabel: string | null;
  category: ReportCategory;
  priority: boolean;
  description: string;
  evidenceCount: number;
  status: ReportStatus;
  resolutionAction: ResolutionAction | null;
  reporter: { id: string; name: string; email: string | null; role: UserRole };
  targetUserId: string | null;
  targetUserName: string | null;
  targetUserStatus: UserStatus | null;
  listing: { id: string; title: string | null; status: string | null } | null;
  claim: { id: string; status: string | null } | null;
  reviewedBy: { id: string; name: string | null } | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminReportDetail extends AdminReport {
  outcomeNotes: string | null;
  evidence: { path: string; url: string | null }[];
  targetUser: {
    id: string;
    name: string | null;
    role: UserRole | null;
    status: UserStatus | null;
    email: string | null;
    phone: string | null;
    priorReports: number;
  } | null;
}

export interface Paginated<T> {
  items: T[];
  meta: PaginationMeta;
}

export interface UploadedEvidence {
  path: string;
  previewUrl: string | null;
}

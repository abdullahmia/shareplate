import type {
  OrganizationDocumentType,
  OrganizationRole,
  OrganizationType,
  PaginationMeta,
  VerificationStatus,
} from '@shareplate/common';

export interface OrganizationDocument {
  id: string;
  documentType: OrganizationDocumentType;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  expiresRetentionAt: string | null;
  purgedAt: string | null;
  createdAt: string;
}

export interface Organization {
  id: string;
  ownerUserId: string;
  orgRole: OrganizationRole;
  name: string;
  orgType: OrganizationType;
  registrationNumber: string;
  contactPersonName: string;
  contactPhone: string;
  addressLine: string;
  areaId: string | null;
  lat: number | null;
  lng: number | null;
  estimatedBeneficiaries: number | null;
  verificationStatus: VerificationStatus;
  verifiedBadge: boolean;
  adminReviewReason: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MyOrganization extends Organization {
  memberRole: 'owner' | 'staff';
  documents: OrganizationDocument[];
}

export interface VerificationQueueItem extends Organization {
  owner: { id: string; name: string; email: string | null; phone: string | null };
  documentCount: number;
}

export interface VerificationQueueResponse {
  items: VerificationQueueItem[];
  meta: PaginationMeta;
}

export interface VerificationDetail extends Organization {
  reviewedBy: string | null;
  owner: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    status: string;
    createdAt: string;
  } | null;
  documents: (OrganizationDocument & {
    signedUrl: string | null;
    signedUrlExpiresAt: string | null;
  })[];
}

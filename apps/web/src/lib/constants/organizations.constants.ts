import type {
  OrganizationDocumentType,
  OrganizationType,
  VerificationStatus,
} from '@shareplate/common';
import type { BadgeProps } from '@/lib/ui/badge.ui';

export const ORGANIZATION_TYPE_LABELS: Record<OrganizationType, string> = {
  ngo: 'NGO',
  charity: 'Charity',
  orphanage: 'Orphanage',
  shelter: 'Shelter',
  community_kitchen: 'Community Kitchen',
  restaurant: 'Restaurant',
  hotel: 'Hotel',
  caterer: 'Caterer',
  grocery: 'Grocery',
  company: 'Company',
};

export const DOCUMENT_TYPE_LABELS: Record<OrganizationDocumentType, string> = {
  registration_certificate: 'Registration Certificate',
  tax_id: 'Tax ID (TIN/BIN)',
  trade_license: 'Trade License',
  authorization_letter: 'Authorization Letter',
  other: 'Other Supporting Document',
};

export const VERIFICATION_STATUS_META: Record<
  VerificationStatus,
  { label: string; variant: NonNullable<BadgeProps['variant']> }
> = {
  pending: { label: 'Pending Review', variant: 'warning' },
  info_requested: { label: 'More Information Requested', variant: 'warning' },
  rejected: { label: 'Rejected', variant: 'danger' },
  approved: { label: 'Approved', variant: 'success' },
};

export const DOCUMENT_ACCEPT_ATTRIBUTE = 'application/pdf,image/jpeg,image/png';

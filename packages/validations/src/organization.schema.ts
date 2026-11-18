import {
  DONOR_ORGANIZATION_TYPES,
  ORGANIZATION_DOCUMENT_TYPES,
  ORGANIZATION_ROLES,
  ORGANIZATION_TYPES,
  RECIPIENT_ORGANIZATION_TYPES,
  VERIFICATION_DECISIONS,
  VERIFICATION_STATUSES,
} from '@shareplate/common';
import { z } from 'zod';

const organizationDetailsSchema = z.object({
  name: z.string().trim().min(2, 'Organization name is required').max(150),
  orgType: z.enum(ORGANIZATION_TYPES),
  registrationNumber: z.string().trim().min(2, 'Registration number is required').max(80),
  contactPersonName: z.string().trim().min(2).max(120),
  contactPhone: z.string().trim().min(7).max(20),
  addressLine: z.string().trim().min(5).max(300),
  areaId: z.string().uuid().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
  estimatedBeneficiaries: z.number().int().positive().optional(),
});

const hasPairedCoordinates = (data: { lat?: number; lng?: number }) =>
  (data.lat === undefined) === (data.lng === undefined);

const pairedCoordinatesIssue = {
  message: 'Both latitude and longitude are required to pin a location',
  path: ['lat'],
};

/**
 * Returns whether an organization type is valid for the given organization role
 * (recipients are NGOs/shelters/etc., business donors are restaurants/hotels/etc.).
 */
export function isOrganizationTypeAllowedForRole(
  orgType: string,
  orgRole: (typeof ORGANIZATION_ROLES)[number],
): boolean {
  const allowed: readonly string[] =
    orgRole === 'recipient' ? RECIPIENT_ORGANIZATION_TYPES : DONOR_ORGANIZATION_TYPES;
  return allowed.includes(orgType);
}

export const createOrganizationSchema = organizationDetailsSchema
  .extend({ orgRole: z.enum(ORGANIZATION_ROLES) })
  .refine((data) => isOrganizationTypeAllowedForRole(data.orgType, data.orgRole), {
    message: 'Organization type does not match the organization role',
    path: ['orgType'],
  })
  .refine(hasPairedCoordinates, pairedCoordinatesIssue);

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

/**
 * All fields optional: an empty body resubmits the organization for review unchanged,
 * e.g. after uploading the documents an administrator asked for.
 */
export const updateOrganizationSchema = organizationDetailsSchema
  .partial()
  .refine(hasPairedCoordinates, pairedCoordinatesIssue);

export type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export const uploadOrganizationDocumentSchema = z.object({
  documentType: z.enum(ORGANIZATION_DOCUMENT_TYPES),
});

export type UploadOrganizationDocumentInput = z.infer<typeof uploadOrganizationDocumentSchema>;

export const adminVerificationQueueQuerySchema = z.object({
  status: z.enum(VERIFICATION_STATUSES).optional(),
  orgRole: z.enum(ORGANIZATION_ROLES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type AdminVerificationQueueQuery = z.infer<typeof adminVerificationQueueQuerySchema>;

export const adminVerificationDecisionSchema = z
  .object({
    decision: z.enum(VERIFICATION_DECISIONS),
    reason: z.string().trim().max(1000).optional(),
  })
  .refine(
    (data) => data.decision === 'approved' || (data.reason && data.reason.trim().length >= 5),
    {
      message: 'A reason of at least 5 characters is required when rejecting or requesting info',
      path: ['reason'],
    },
  );

export type AdminVerificationDecisionInput = z.infer<typeof adminVerificationDecisionSchema>;

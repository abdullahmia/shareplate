import { ORGANIZATION_TYPES } from '@shareplate/common';
import { z } from 'zod';

export const createOrganizationSchema = z.object({
  orgRole: z.enum(['recipient', 'donor']),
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

export type CreateOrganizationInput = z.infer<typeof createOrganizationSchema>;

export const adminVerificationDecisionSchema = z
  .object({
    decision: z.enum(['approved', 'rejected', 'info_requested']),
    reason: z.string().trim().max(1000).optional(),
  })
  .refine(
    (data) =>
      data.decision === 'approved' || (data.reason && data.reason.trim().length >= 5),
    {
      message: 'A reason of at least 5 characters is required when rejecting or requesting info',
      path: ['reason'],
    },
  );

export type AdminVerificationDecisionInput = z.infer<typeof adminVerificationDecisionSchema>;

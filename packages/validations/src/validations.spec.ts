import { describe, expect, it } from 'vitest';
import {
  adminVerificationDecisionSchema,
  adminVerificationQueueQuerySchema,
  confirmHandoverSchema,
  createListingSchema,
  createOrganizationSchema,
  createRatingSchema,
  registerSchema,
  updateOrganizationSchema,
  uploadOrganizationDocumentSchema,
} from './index';

describe('@shareplate/validations schemas', () => {
  describe('registerSchema (FR-01, NFR-13)', () => {
    it('accepts valid registration with email and termsAccepted=true', () => {
      const parsed = registerSchema.safeParse({
        name: 'Dhaka Food Bank',
        email: 'contact@dhakafoodbank.org',
        password: 'Password123!',
        role: 'recipient',
        termsAccepted: true,
      });
      expect(parsed.success).toBe(true);
    });

    it('rejects registration when neither email nor phone is provided', () => {
      const parsed = registerSchema.safeParse({
        name: 'Test User',
        password: 'Password123!',
        role: 'donor',
        termsAccepted: true,
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe('adminVerificationDecisionSchema (FR-10)', () => {
    it('requires a reason when rejecting an organization', () => {
      const rejectedNoReason = adminVerificationDecisionSchema.safeParse({
        decision: 'rejected',
      });
      expect(rejectedNoReason.success).toBe(false);

      const rejectedWithReason = adminVerificationDecisionSchema.safeParse({
        decision: 'rejected',
        reason: 'Registration certificate is unreadable',
      });
      expect(rejectedWithReason.success).toBe(true);
    });
  });

  describe('organization schemas (FR-09, FR-13)', () => {
    const validOrganization = {
      orgRole: 'recipient' as const,
      name: 'Asha Shelter',
      orgType: 'shelter' as const,
      registrationNumber: 'NGO-2024-001',
      contactPersonName: 'Rahima Begum',
      contactPhone: '+8801711000000',
      addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
    };

    it('accepts a recipient organization with a recipient organization type', () => {
      expect(createOrganizationSchema.safeParse(validOrganization).success).toBe(true);
    });

    it('rejects an organization type that does not match the organization role', () => {
      const parsed = createOrganizationSchema.safeParse({
        ...validOrganization,
        orgType: 'restaurant',
      });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.flatten().fieldErrors.orgType).toBeDefined();
    });

    it('requires latitude and longitude together', () => {
      expect(createOrganizationSchema.safeParse({ ...validOrganization, lat: 23.7 }).success).toBe(
        false,
      );
      expect(updateOrganizationSchema.safeParse({ lat: 23.7, lng: 90.4 }).success).toBe(true);
    });

    it('accepts an empty update body as a resubmission', () => {
      expect(updateOrganizationSchema.safeParse({}).success).toBe(true);
    });

    it('validates document types and coerces queue pagination params', () => {
      expect(
        uploadOrganizationDocumentSchema.safeParse({ documentType: 'trade_license' }).success,
      ).toBe(true);
      expect(uploadOrganizationDocumentSchema.safeParse({ documentType: 'selfie' }).success).toBe(
        false,
      );
      expect(
        adminVerificationQueueQuerySchema.parse({ status: 'pending', page: '2', limit: '10' }),
      ).toEqual({ status: 'pending', page: 2, limit: 10 });
    });
  });

  describe('createListingSchema (FR-14, FR-15, NFR-22)', () => {
    const validListing = {
      title: 'Fresh Biryani Trays',
      categoryId: '11111111-1111-4111-8111-111111111111',
      quantity: 25,
      unitId: '22222222-2222-4222-8222-222222222222',
      storageNotes: 'Kept warm in insulated containers',
      preparedAt: '2026-11-18T10:00:00.000Z',
      pickupWindowStart: '2026-11-18T11:00:00.000Z',
      pickupWindowEnd: '2026-11-18T14:00:00.000Z',
      expiresAt: '2026-11-18T16:00:00.000Z',
      areaId: '33333333-3333-4333-8333-333333333333',
      exactAddress: 'House 12, Road 5, Dhanmondi, Dhaka',
      lat: 23.7461,
      lng: 90.3742,
      contactPhone: '+8801711000000',
      safetyConfirmed: true as const,
    };

    it('accepts valid listing payload', () => {
      const parsed = createListingSchema.safeParse(validListing);
      expect(parsed.success).toBe(true);
    });

    it('rejects listing when pickupWindowEnd is after expiresAt', () => {
      const parsed = createListingSchema.safeParse({
        ...validListing,
        pickupWindowEnd: '2026-11-18T18:00:00.000Z',
      });
      expect(parsed.success).toBe(false);
    });
  });

  describe('confirmHandoverSchema (FR-34) & createRatingSchema (FR-43)', () => {
    it('validates 6-digit handover code and 1-5 rating score', () => {
      expect(confirmHandoverSchema.safeParse({ handoverCode: '482910' }).success).toBe(true);
      expect(confirmHandoverSchema.safeParse({ handoverCode: '12345' }).success).toBe(false);
      expect(createRatingSchema.safeParse({ score: 5, comment: 'Great pickup!' }).success).toBe(
        true,
      );
      expect(createRatingSchema.safeParse({ score: 6 }).success).toBe(false);
    });
  });
});

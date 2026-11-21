import { describe, expect, it } from 'vitest';
import {
  adminAnalyticsQuerySchema,
  adminListingsQuerySchema,
  adminRemoveListingSchema,
  adminSuspendUserSchema,
  adminUsersQuerySchema,
  adminVerificationDecisionSchema,
  auditLogQuerySchema,
  REFERENCE_DATA_SCHEMAS,
  referenceDataTypeSchema,
  adminVerificationQueueQuerySchema,
  confirmHandoverSchema,
  contactInquirySchema,
  createListingSchema,
  createOrganizationSchema,
  createRecurringScheduleSchema,
  getListingTimingIssues,
  impactQuerySchema,
  impactReceiptQuerySchema,
  listNotificationsQuerySchema,
  sendClaimMessageSchema,
  updateNotificationPreferencesSchema,
  updateListingSchema,
  createRatingSchema,
  registerSchema,
  updateOrganizationSchema,
  updatePickupArrangementSchema,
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
    const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
    const validListing = {
      title: 'Fresh Biryani Trays',
      categoryId: '11111111-1111-4111-8111-111111111111',
      quantity: 25,
      unitId: '22222222-2222-4222-8222-222222222222',
      dietaryTags: ['halal'],
      storageNotes: 'Kept warm in insulated containers',
      preparedAt: inHours(-1),
      pickupWindowStart: inHours(0),
      pickupWindowEnd: inHours(3),
      expiresAt: inHours(5),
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
        pickupWindowEnd: inHours(6),
      });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.flatten().fieldErrors.pickupWindowEnd).toContain(
        'Pickup window must end on or before food expiry time',
      );
    });

    it('rejects an expiry time in the past', () => {
      const parsed = createListingSchema.safeParse({
        ...validListing,
        preparedAt: inHours(-5),
        pickupWindowStart: inHours(-4),
        pickupWindowEnd: inHours(-2),
        expiresAt: inHours(-1),
      });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.flatten().fieldErrors.expiresAt).toContain(
        'Expiry time must be in the future',
      );
    });

    it('rejects missing safety confirmation and unknown dietary tags', () => {
      const parsed = createListingSchema.safeParse({
        ...validListing,
        safetyConfirmed: false,
        dietaryTags: ['keto'],
      });
      expect(parsed.success).toBe(false);
      const errors = parsed.error?.flatten().fieldErrors;
      expect(errors?.safetyConfirmed).toBeDefined();
      expect(errors?.dietaryTags).toBeDefined();
    });

    it('rejects more than 5 photos', () => {
      const photos = Array.from({ length: 6 }, (_, i) => `https://cdn.example/p${i}.jpg`);
      expect(createListingSchema.safeParse({ ...validListing, photos }).success).toBe(false);
    });
  });

  describe('getListingTimingIssues (FR-15)', () => {
    it('only checks rules whose values are present', () => {
      expect(getListingTimingIssues({ pickupWindowStart: '2030-01-01T10:00:00Z' })).toEqual([]);
      expect(
        getListingTimingIssues(
          { preparedAt: '2030-01-01T12:00:00Z', expiresAt: '2030-01-01T11:00:00Z' },
          new Date('2029-12-31T00:00:00Z'),
        ),
      ).toEqual([{ path: 'expiresAt', message: 'Expiry time must be after prepared-at time' }]);
    });
  });

  describe('updateListingSchema (FR-18, NFR-22)', () => {
    it('accepts a partial update that does not affect food safety', () => {
      expect(updateListingSchema.safeParse({ title: 'Updated title' }).success).toBe(true);
    });

    it('requires a new safety confirmation when timing or storage changes', () => {
      const parsed = updateListingSchema.safeParse({ storageNotes: 'Refrigerated' });
      expect(parsed.success).toBe(false);
      expect(parsed.error?.flatten().fieldErrors.safetyConfirmed).toBeDefined();
      expect(
        updateListingSchema.safeParse({ storageNotes: 'Refrigerated', safetyConfirmed: true })
          .success,
      ).toBe(true);
    });

    it('rejects an empty update and a half-updated pin', () => {
      expect(updateListingSchema.safeParse({}).success).toBe(false);
      expect(updateListingSchema.safeParse({ lat: 23.7 }).success).toBe(false);
    });
  });

  describe('createRecurringScheduleSchema (FR-21)', () => {
    it('normalizes days and validates time and time zone', () => {
      const parsed = createRecurringScheduleSchema.parse({
        templateListingId: '11111111-1111-4111-8111-111111111111',
        days: [5, 1, 1, 3],
        publishTime: '18:30',
        safetyConfirmed: true,
      });
      expect(parsed.days).toEqual([1, 3, 5]);
      expect(parsed.timezone).toBe('Asia/Dhaka');
      expect(
        createRecurringScheduleSchema.safeParse({ ...parsed, timezone: 'Mars/Olympus' }).success,
      ).toBe(false);
      expect(
        createRecurringScheduleSchema.safeParse({ ...parsed, publishTime: '25:00' }).success,
      ).toBe(false);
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

  describe('Notification & message schemas (FR-37, FR-41, FR-42)', () => {
    it('reads unreadOnly from the query string', () => {
      expect(listNotificationsQuerySchema.parse({ unreadOnly: 'true' })).toEqual({ unreadOnly: true, page: 1, limit: 20 });
      expect(listNotificationsQuerySchema.parse({}).unreadOnly).toBe(false);
      expect(listNotificationsQuerySchema.safeParse({ limit: '500' }).success).toBe(false);
    });

    it('accepts known events once each, with in-app defaulting on', () => {
      const parsed = updateNotificationPreferencesSchema.parse({
        preferences: [{ eventType: 'claim_accepted', email: false, sms: true }],
      });
      expect(parsed.preferences[0]).toEqual({ eventType: 'claim_accepted', inApp: true, email: false, sms: true, webPush: false });
      expect(updateNotificationPreferencesSchema.safeParse({ preferences: [{ eventType: 'made_up', email: true, sms: true }] }).success).toBe(false);
      const twice = { eventType: 'claim_received', email: true, sms: false };
      expect(updateNotificationPreferencesSchema.safeParse({ preferences: [twice, twice] }).success).toBe(false);
    });

    it('trims chat messages and rejects empty or oversized ones', () => {
      expect(sendClaimMessageSchema.parse({ text: '  On the way  ' })).toEqual({ text: 'On the way' });
      expect(sendClaimMessageSchema.safeParse({ text: '   ' }).success).toBe(false);
      expect(sendClaimMessageSchema.safeParse({ text: 'x'.repeat(2001) }).success).toBe(false);
    });
  });

  describe('updatePickupArrangementSchema (FR-29)', () => {
    const valid = {
      collectorName: 'Karim Mia',
      collectorPhone: '+880 1722-222222',
      estimatedArrivalAt: '2026-11-21T14:30:00+06:00',
    };

    it('accepts a collector, phone and an offset timestamp', () => {
      expect(updatePickupArrangementSchema.safeParse(valid).success).toBe(true);
    });

    it('rejects a malformed phone, a short name or a missing time', () => {
      expect(updatePickupArrangementSchema.safeParse({ ...valid, collectorPhone: 'call me' }).success).toBe(false);
      expect(updatePickupArrangementSchema.safeParse({ ...valid, collectorName: 'K' }).success).toBe(false);
      expect(updatePickupArrangementSchema.safeParse({ ...valid, estimatedArrivalAt: '' }).success).toBe(false);
    });
  });

  describe('Impact query schemas (FR-49, FR-51)', () => {
    it('defaults pagination and accepts an optional inclusive range', () => {
      expect(impactQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
      expect(impactQuerySchema.safeParse({ from: '2026-01-01', to: '2026-01-01' }).success).toBe(true);
      expect(impactQuerySchema.safeParse({ from: '2026-02-01', to: '2026-01-31' }).success).toBe(false);
      expect(impactQuerySchema.safeParse({ from: '2026-02-30' }).success).toBe(false);
      expect(impactQuerySchema.safeParse({ to: '01/02/2026' }).success).toBe(false);
    });

    it('requires both receipt dates and caps the period at 366 days', () => {
      expect(impactReceiptQuerySchema.safeParse({ from: '2026-01-01', to: '2026-12-31' }).success).toBe(true);
      expect(impactReceiptQuerySchema.safeParse({ from: '2024-01-01', to: '2024-12-31' }).success).toBe(true);
      expect(impactReceiptQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-02' }).success).toBe(false);
      expect(impactReceiptQuerySchema.safeParse({ from: '2026-01-01' }).success).toBe(false);
    });
  });

  describe('administration schemas (FR-53 to FR-57)', () => {
    it('requires a moderation reason and limits sanctions to suspend or ban', () => {
      expect(adminSuspendUserSchema.parse({ reason: '  Repeated no-shows  ' })).toEqual({
        reason: 'Repeated no-shows',
        status: 'suspended',
      });
      expect(adminSuspendUserSchema.safeParse({ reason: 'abc' }).success).toBe(false);
      expect(adminSuspendUserSchema.safeParse({ reason: 'Repeated no-shows', status: 'active' }).success).toBe(false);
      expect(adminRemoveListingSchema.safeParse({}).success).toBe(false);
    });

    it('drops empty search text and coerces pagination', () => {
      expect(adminUsersQuerySchema.parse({ q: '  ', page: '2' })).toEqual({ q: undefined, page: 2, limit: 20 });
      expect(adminUsersQuerySchema.safeParse({ role: 'superuser' }).success).toBe(false);
      expect(adminListingsQuerySchema.safeParse({ status: 'closed', areaId: 'not-a-uuid' }).success).toBe(false);
      expect(adminListingsQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    });

    it('keeps analytics ranges ordered and within 366 days', () => {
      expect(adminAnalyticsQuerySchema.safeParse({}).success).toBe(true);
      expect(adminAnalyticsQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-01' }).success).toBe(true);
      expect(adminAnalyticsQuerySchema.safeParse({ from: '2026-01-01', to: '2027-01-02' }).success).toBe(false);
      expect(adminAnalyticsQuerySchema.safeParse({ from: '2026-11-21', to: '2026-11-20' }).success).toBe(false);
      expect(auditLogQuerySchema.safeParse({ from: '2026-02-30' }).success).toBe(false);
    });

    it('validates reference items per list', () => {
      expect(referenceDataTypeSchema.safeParse('units').success).toBe(true);
      expect(referenceDataTypeSchema.safeParse('cities').success).toBe(false);
      const { categories, allergens, units, areas } = REFERENCE_DATA_SCHEMAS;
      expect(categories.create.safeParse({ slug: 'a--b', nameEn: 'Ab', nameBn: 'ক' }).success).toBe(false);
      expect(allergens.create.parse({ slug: 'NUTS', nameEn: 'Nuts', nameBn: 'বাদাম' }).slug).toBe('nuts');
      expect(units.create.safeParse({ code: 'a-very-long-unit-code-x', nameEn: 'Long', nameBn: 'ক', mealsPerUnit: 1, kgPerUnit: 1 }).success).toBe(false);
      expect(units.update.parse({ mealsPerUnit: '3.5' })).toEqual({ mealsPerUnit: 3.5 });
      expect(areas.create.parse({ slug: 'bashundhara', nameEn: 'Bashundhara', nameBn: 'বসুন্ধরা', lat: 23.82, lng: 90.43 })).toMatchObject({ city: 'Dhaka', isActive: true });
      expect(areas.update.safeParse({ lng: 100 }).success).toBe(false);
    });
  });

  describe('contactInquirySchema (FR-58)', () => {
    const inquiry = {
      name: 'Rahima Akter',
      email: 'rahima@example.com',
      subject: 'Partnering as a kitchen',
      message: 'We would like to collect surplus food every evening.',
    };

    it('accepts a valid inquiry, trims fields and treats a blank phone as not provided', () => {
      const parsed = contactInquirySchema.parse({ ...inquiry, name: '  Rahima Akter ', phone: '   ' });
      expect(parsed.name).toBe('Rahima Akter');
      expect(parsed.phone).toBeUndefined();
      expect(contactInquirySchema.safeParse({ ...inquiry, phone: '+8801711111111' }).success).toBe(true);
    });

    it('rejects invalid emails and phones', () => {
      expect(contactInquirySchema.safeParse({ ...inquiry, email: 'not-an-email' }).success).toBe(false);
      expect(contactInquirySchema.safeParse({ ...inquiry, phone: '12ab' }).success).toBe(false);
    });

    it('enforces the length limits of contact_inquiries', () => {
      expect(contactInquirySchema.safeParse({ ...inquiry, name: 'R' }).success).toBe(false);
      expect(contactInquirySchema.safeParse({ ...inquiry, subject: 'Hi' }).success).toBe(false);
      expect(contactInquirySchema.safeParse({ ...inquiry, message: 'Too short' }).success).toBe(false);
      expect(contactInquirySchema.safeParse({ ...inquiry, message: 'a'.repeat(2001) }).success).toBe(false);
      expect(contactInquirySchema.safeParse({ ...inquiry, message: 'a'.repeat(2000) }).success).toBe(true);
    });
  });
});

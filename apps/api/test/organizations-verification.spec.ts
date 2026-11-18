import fastifyMultipart from '@fastify/multipart';
import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type AuthenticatedUser, ERROR_CODES, MAX_DOCUMENT_SIZE_BYTES } from '@shareplate/common';
import { adminVerificationDecisionSchema } from '@shareplate/validations';
import { eq } from 'drizzle-orm';
import Fastify, { type FastifyRequest } from 'fastify';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { VerifiedRecipientGuard } from '../src/common/guards/verified-recipient.guard';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import {
  auditLogs,
  notifications,
  type Organization,
  organizationDocuments,
  organizationMembers,
  organizations,
} from '../src/database/schema';
import { AdminController } from '../src/modules/admin/admin.controller';
import { OrganizationsController } from '../src/modules/organizations/organizations.controller';
import { OrganizationsService } from '../src/modules/organizations/organizations.service';
import {
  createDatabaseService,
  createTestDatabase,
  createTestDocument,
  createTestOrganization,
  createTestUser,
  getAreaId,
  type TestDatabase,
} from './support/test-database';

function pdfBuffer(sizeBytes: number): Buffer {
  const buffer = Buffer.alloc(sizeBytes);
  buffer.write('%PDF-1.7\n');
  return buffer;
}

function createStorageMock() {
  const bucket = {
    upload: vi.fn().mockResolvedValue({ data: { path: 'ok' }, error: null }),
    remove: vi.fn().mockResolvedValue({ data: [], error: null }),
    createSignedUrls: vi.fn(async (paths: string[]) => ({
      data: paths.map((p) => ({ path: p, signedUrl: `https://signed.example/${p}`, error: null })),
      error: null,
    })),
  };
  return { bucket, from: vi.fn(() => bucket) };
}

function createHttpContext(req: Record<string, unknown>, handler = {}, cls = {}): ExecutionContext {
  return {
    getHandler: () => handler,
    getClass: () => cls,
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function multipartRequest(
  parts: Array<
    | { type: 'field'; fieldname: string; value: string }
    | { type: 'file'; filename: string; toBuffer: () => Promise<Buffer> }
  >,
): FastifyRequest {
  return {
    isMultipart: () => true,
    parts: async function* () {
      for (const part of parts) yield part;
    },
  } as unknown as FastifyRequest;
}

describe('Spec 03: Organization Verification Tests', () => {
  let database: TestDatabase;
  let recipient: AuthenticatedUser;
  let admin: AuthenticatedUser;

  beforeAll(async () => {
    database = await createTestDatabase();
  }, 30_000);
  afterAll(() => database.close());
  beforeEach(async () => {
    await database.reset();
    recipient = await createTestUser(database, { name: 'Asha Shelter', role: 'recipient' });
    admin = await createTestUser(database, { name: 'Platform Admin', role: 'admin' });
  });

  function organizationsService(storage = createStorageMock()) {
    return new OrganizationsService(createDatabaseService(database, { storage }));
  }

  async function findOrganization(id: string) {
    const [organization] = await database.db
      .select()
      .from(organizations)
      .where(eq(organizations.id, id));
    return organization;
  }

  async function findDocuments(organizationId: string) {
    return database.db
      .select()
      .from(organizationDocuments)
      .where(eq(organizationDocuments.organizationId, organizationId));
  }

  describe('Organization Submission (FR-09, FR-13)', () => {
    it('creates a pending organization and an owner membership in one transaction', async () => {
      const areaId = await getAreaId(database);

      const result = await organizationsService().createOrganization(recipient, {
        orgRole: 'recipient',
        name: 'Asha Shelter',
        orgType: 'shelter',
        registrationNumber: 'NGO-2024-001',
        contactPersonName: 'Rahima Begum',
        contactPhone: '+8801711000000',
        addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
        areaId,
        lat: 23.7461,
        lng: 90.3742,
        estimatedBeneficiaries: 120,
      });

      expect(result).toMatchObject({
        ownerUserId: recipient.id,
        verificationStatus: 'pending',
        verifiedBadge: false,
        memberRole: 'owner',
        areaId,
        lat: 23.7461,
        lng: 90.3742,
        documents: [],
      });
      const members = await database.db
        .select()
        .from(organizationMembers)
        .where(eq(organizationMembers.organizationId, result.id));
      expect(members).toMatchObject([{ userId: recipient.id, memberRole: 'owner' }]);
    });

    it('rejects a second organization for the same user with 409 Conflict', async () => {
      await createTestOrganization(database, recipient);

      await expect(
        organizationsService().createOrganization(recipient, {
          orgRole: 'recipient',
          name: 'Asha Shelter Two',
          orgType: 'ngo',
          registrationNumber: 'NGO-2024-002',
          contactPersonName: 'Rahima Begum',
          contactPhone: '+8801711000000',
          addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
        }),
      ).rejects.toThrow(ConflictException);
      expect(await database.db.select().from(organizations)).toHaveLength(1);
    });

    it('rejects an organization role that does not match the account role', async () => {
      await expect(
        organizationsService().createOrganization(recipient, {
          orgRole: 'donor',
          name: 'Kacchi Bhai',
          orgType: 'restaurant',
          registrationNumber: 'TL-998877',
          contactPersonName: 'Manager',
          contactPhone: '+8801711000000',
          addressLine: 'Road 27, Gulshan, Dhaka',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(await database.db.select().from(organizations)).toHaveLength(0);
    });

    it('returns 404 from /organizations/me before anything is submitted', async () => {
      await expect(organizationsService().getMyOrganization(recipient)).rejects.toThrow(
        NotFoundException,
      );
    });
  });

  describe('Resubmission (FR-09, Sec 6.3)', () => {
    it('updates a rejected organization, returns it to pending and clears document retention', async () => {
      const organization = await createTestOrganization(database, recipient, {
        verificationStatus: 'rejected',
        adminReviewReason: 'Certificate is unreadable',
      });
      const older = await createTestDocument(database, organization.id, {
        expiresRetentionAt: new Date(Date.now() + 86_400_000),
        createdAt: new Date('2026-01-01T00:00:00Z'),
      });
      const newer = await createTestDocument(database, organization.id, {
        documentType: 'tax_id',
        expiresRetentionAt: new Date(Date.now() + 86_400_000),
      });

      const updated = await organizationsService().updateOrganization(recipient, organization.id, {
        name: 'Asha Shelter Home',
        lat: 23.8,
        lng: 90.4,
      });

      expect(updated).toMatchObject({
        name: 'Asha Shelter Home',
        orgType: 'shelter',
        verificationStatus: 'pending',
        verifiedBadge: false,
        lat: 23.8,
        lng: 90.4,
        memberRole: 'owner',
      });
      expect(updated.documents.map((doc) => doc.id)).toEqual([newer.id, older.id]);
      expect(updated.documents.every((doc) => doc.expiresRetentionAt === null)).toBe(true);
      expect((await findOrganization(organization.id))!.updatedAt.getTime()).toBeGreaterThan(
        organization.updatedAt.getTime(),
      );
    });

    it('only lets the owner resubmit and rejects an organization type of the other role', async () => {
      const organization = await createTestOrganization(database, recipient);
      const staff = await createTestUser(database, { role: 'recipient' });
      await database.db
        .insert(organizationMembers)
        .values({ organizationId: organization.id, userId: staff.id, memberRole: 'staff' });

      await expect(
        organizationsService().updateOrganization(staff, organization.id, { name: 'Renamed' }),
      ).rejects.toThrow(ForbiddenException);
      await expect(
        organizationsService().updateOrganization(recipient, organization.id, {
          orgType: 'restaurant',
        }),
      ).rejects.toThrow(BadRequestException);
      expect((await findOrganization(organization.id))?.name).toBe('Asha Shelter');
    });
  });

  describe('Document Validation (FR-09, NFR-10)', () => {
    async function uploadSetup(overrides: Partial<Organization> = {}) {
      const organization = await createTestOrganization(database, recipient, overrides);
      const storage = createStorageMock();
      const controller = new OrganizationsController(organizationsService(storage));
      return { controller, storage, organizationId: organization.id };
    }

    it('rejects an .exe disguised as a PDF with 400 UNSUPPORTED_FILE_TYPE', async () => {
      const { controller, storage, organizationId } = await uploadSetup();
      const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // "MZ" header

      await expect(
        controller.uploadDocument(
          recipient,
          organizationId,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'registration_certificate' },
            { type: 'file', filename: 'certificate.pdf', toBuffer: async () => exe },
          ]),
        ),
      ).rejects.toMatchObject({
        status: 400,
        response: { errorCode: ERROR_CODES.UNSUPPORTED_FILE_TYPE },
      });
      expect(storage.bucket.upload).not.toHaveBeenCalled();
    });

    it('rejects a 12 MB PDF with 400 FILE_TOO_LARGE', async () => {
      const { controller, storage, organizationId } = await uploadSetup();
      const tooLarge = Object.assign(new Error('request file too large'), {
        code: 'FST_REQ_FILE_TOO_LARGE',
      });

      await expect(
        controller.uploadDocument(
          recipient,
          organizationId,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'registration_certificate' },
            {
              type: 'file',
              filename: 'certificate.pdf',
              toBuffer: async () => {
                throw tooLarge;
              },
            },
          ]),
        ),
      ).rejects.toMatchObject({
        status: 400,
        response: { errorCode: ERROR_CODES.FILE_TOO_LARGE },
      });

      // Service-level guard holds even if the stream limit were bypassed
      await expect(
        controller.uploadDocument(
          recipient,
          organizationId,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'registration_certificate' },
            {
              type: 'file',
              filename: 'certificate.pdf',
              toBuffer: async () => pdfBuffer(12 * 1024 * 1024),
            },
          ]),
        ),
      ).rejects.toMatchObject({ status: 400, response: { errorCode: ERROR_CODES.FILE_TOO_LARGE } });
      expect(storage.bucket.upload).not.toHaveBeenCalled();
      expect(await findDocuments(organizationId)).toHaveLength(0);
    });

    it('stores a valid 2 MB PDF in the private verification-docs bucket under the org folder', async () => {
      const { controller, storage, organizationId } = await uploadSetup();
      const twoMb = pdfBuffer(2 * 1024 * 1024);

      const doc = await controller.uploadDocument(
        recipient,
        organizationId,
        multipartRequest([
          { type: 'field', fieldname: 'documentType', value: 'registration_certificate' },
          { type: 'file', filename: 'certificate.pdf', toBuffer: async () => twoMb },
        ]),
      );

      expect(storage.from).toHaveBeenCalledWith('verification-docs');
      const [storedPath, storedBody, options] = storage.bucket.upload.mock.calls[0]!;
      expect(storedPath).toMatch(new RegExp(`^${organizationId}/[0-9a-f-]{36}\\.pdf$`));
      expect(storedBody).toBe(twoMb);
      expect(options).toMatchObject({ contentType: 'application/pdf', upsert: false });
      expect(doc).toMatchObject({
        documentType: 'registration_certificate',
        mimeType: 'application/pdf',
        fileSizeBytes: twoMb.length,
      });
      expect(twoMb.length).toBeLessThan(MAX_DOCUMENT_SIZE_BYTES);
      expect(await findDocuments(organizationId)).toMatchObject([
        { id: doc.id, filePath: storedPath, fileName: 'certificate.pdf' },
      ]);
    });

    it('rejects an unknown documentType field with 400', async () => {
      const { controller, organizationId } = await uploadSetup();
      await expect(
        controller.uploadDocument(
          recipient,
          organizationId,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'selfie' },
            { type: 'file', filename: 'c.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('returns 403 when uploading to another organization (NFR-12)', async () => {
      const otherOwner = await createTestUser(database, { role: 'recipient' });
      const other = await createTestOrganization(database, otherOwner, { name: 'Other Shelter' });
      const storage = createStorageMock();
      const controller = new OrganizationsController(organizationsService(storage));

      await expect(
        controller.uploadDocument(
          recipient,
          other.id,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'tax_id' },
            { type: 'file', filename: 'tax.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(storage.bucket.upload).not.toHaveBeenCalled();
    });

    it('returns 409 when uploading to an already approved organization', async () => {
      const { controller, organizationId } = await uploadSetup({
        verificationStatus: 'approved',
        verifiedBadge: true,
      });
      await expect(
        controller.uploadDocument(
          recipient,
          organizationId,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'tax_id' },
            { type: 'file', filename: 'tax.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow(ConflictException);
    });

    it('removes the stored file again when the document row cannot be saved', async () => {
      const { controller, storage, organizationId } = await uploadSetup();
      // The organization disappears between the upload and the insert, so the insert fails
      storage.bucket.upload.mockImplementationOnce(async () => {
        await database.db.delete(organizations).where(eq(organizations.id, organizationId));
        return { data: { path: 'ok' }, error: null };
      });

      await expect(
        controller.uploadDocument(
          recipient,
          organizationId,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'tax_id' },
            { type: 'file', filename: 'tax.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow();
      const [storedPath] = storage.bucket.upload.mock.calls[0]!;
      expect(storage.bucket.remove).toHaveBeenCalledWith([storedPath]);
    });
  });

  describe('Multipart upload over a real Fastify instance (NFR-10)', () => {
    const boundary = '----shareplate-test-boundary';

    function multipartBody(documentType: string, fileName: string, content: Buffer): Buffer {
      return Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="documentType"\r\n\r\n${documentType}\r\n` +
            `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${fileName}"\r\n` +
            `Content-Type: application/pdf\r\n\r\n`,
        ),
        content,
        Buffer.from(`\r\n--${boundary}--\r\n`),
      ]);
    }

    async function buildApp() {
      const organization = await createTestOrganization(database, recipient);
      const storage = createStorageMock();
      const controller = new OrganizationsController(organizationsService(storage));

      const app = Fastify();
      await app.register(fastifyMultipart, {
        limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES, files: 1, fields: 10 },
      });
      app.post('/upload', async (request, reply) => {
        try {
          return await controller.uploadDocument(recipient, organization.id, request);
        } catch (error) {
          if (error instanceof HttpException) {
            return reply.status(error.getStatus()).send(error.getResponse());
          }
          throw error;
        }
      });
      return { app, storage };
    }

    it('returns 400 FILE_TOO_LARGE for a 12 MB PDF and 200 for a 2 MB PDF', async () => {
      const { app, storage } = await buildApp();
      const send = (content: Buffer) =>
        app.inject({
          method: 'POST',
          url: '/upload',
          headers: { 'content-type': `multipart/form-data; boundary=${boundary}` },
          payload: multipartBody('registration_certificate', 'certificate.pdf', content),
        });

      const tooLarge = await send(pdfBuffer(12 * 1024 * 1024));
      expect(tooLarge.statusCode).toBe(400);
      expect(tooLarge.json()).toMatchObject({ errorCode: ERROR_CODES.FILE_TOO_LARGE });
      expect(storage.bucket.upload).not.toHaveBeenCalled();

      const ok = await send(pdfBuffer(2 * 1024 * 1024));
      expect(ok.statusCode).toBe(200);
      expect(ok.json()).toMatchObject({ mimeType: 'application/pdf', fileName: 'certificate.pdf' });
      expect(storage.bucket.upload).toHaveBeenCalledTimes(1);

      await app.close();
    });
  });

  describe('Unverified Recipient Block (FR-11)', () => {
    const guard = () => new VerifiedRecipientGuard(createDatabaseService(database));

    it.each(['pending', 'rejected', 'info_requested'] as const)(
      'blocks a Recipient whose organization is %s with 403 RECIPIENT_NOT_VERIFIED',
      async (status) => {
        await createTestOrganization(database, recipient, { verificationStatus: status });
        await expect(
          guard().canActivate(createHttpContext({ user: { ...recipient } })),
        ).rejects.toMatchObject({
          status: 403,
          response: {
            errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED,
            details: { verificationStatus: status },
          },
        });
      },
    );

    it('blocks a Recipient that has not submitted an organization', async () => {
      await expect(
        guard().canActivate(createHttpContext({ user: { ...recipient } })),
      ).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED } });
    });

    it('ignores verification state forged into token metadata', async () => {
      await createTestOrganization(database, recipient);
      const forged = { ...recipient, organizationVerificationStatus: 'approved' as const };
      await expect(guard().canActivate(createHttpContext({ user: forged }))).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('allows an approved Recipient and attaches the organization to req.user', async () => {
      const organization = await createTestOrganization(database, recipient, {
        verificationStatus: 'approved',
        verifiedBadge: true,
      });
      const req = { user: { ...recipient } };
      const allowed = await guard().canActivate(createHttpContext(req));

      expect(allowed).toBe(true);
      expect(req.user).toMatchObject({
        organizationId: organization.id,
        organizationVerificationStatus: 'approved',
      });
    });
  });

  describe('Admin Verification Queue (FR-10)', () => {
    async function seedQueue() {
      const owners = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          createTestUser(database, {
            name: `Owner ${i}`,
            role: i === 4 ? 'donor' : 'recipient',
          }),
        ),
      );
      const at = (day: number) => new Date(`2026-11-0${day}T00:00:00Z`);
      const approved = await createTestOrganization(database, owners[0]!, {
        name: 'Approved Shelter',
        verificationStatus: 'approved',
        verifiedBadge: true,
        updatedAt: at(1),
      });
      const newerPending = await createTestOrganization(database, owners[1]!, {
        name: 'Newer Pending',
        updatedAt: at(5),
      });
      const infoRequested = await createTestOrganization(database, owners[2]!, {
        name: 'Info Requested',
        verificationStatus: 'info_requested',
        updatedAt: at(2),
      });
      const olderPending = await createTestOrganization(database, owners[3]!, {
        name: 'Older Pending',
        updatedAt: at(3),
      });
      const donorPending = await createTestOrganization(database, owners[4]!, {
        name: 'Kacchi Bhai',
        orgRole: 'donor',
        orgType: 'restaurant',
        updatedAt: at(4),
      });
      await createTestDocument(database, olderPending.id);
      await createTestDocument(database, olderPending.id, { purgedAt: new Date() });
      return { approved, newerPending, infoRequested, olderPending, donorPending, owners };
    }

    it('pages through one status oldest first with owner details and active document counts', async () => {
      const seeded = await seedQueue();

      const page = await organizationsService().listVerificationQueue({
        status: 'pending',
        page: 1,
        limit: 2,
      });

      expect(page.meta).toEqual({ page: 1, limit: 2, totalItems: 3, totalPages: 2 });
      expect(page.items.map((item) => item.name)).toEqual(['Older Pending', 'Kacchi Bhai']);
      expect(page.items[0]).toMatchObject({
        owner: { id: seeded.owners[3]!.id, name: 'Owner 3', email: seeded.owners[3]!.email },
        documentCount: 1,
      });

      const recipientsOnly = await organizationsService().listVerificationQueue({
        status: 'pending',
        orgRole: 'recipient',
        page: 1,
        limit: 20,
      });
      expect(recipientsOnly.items.map((item) => item.name)).toEqual([
        'Older Pending',
        'Newer Pending',
      ]);
    });

    it('lists pending, then info requested, then decided organizations without a status filter', async () => {
      await seedQueue();

      const all = await organizationsService().listVerificationQueue({ page: 1, limit: 20 });

      expect(all.meta.totalItems).toBe(5);
      expect(all.items.map((item) => item.name)).toEqual([
        'Older Pending',
        'Kacchi Bhai',
        'Newer Pending',
        'Info Requested',
        'Approved Shelter',
      ]);
    });
  });

  describe('Admin Decision & Audit (FR-10, FR-12, FR-56, Sec 6.3)', () => {
    async function decisionSetup() {
      const organization = await createTestOrganization(database, recipient);
      const document = await createTestDocument(database, organization.id);
      const controller = new AdminController({} as never, organizationsService());
      return { controller, organization, document };
    }

    it('returns 400 when rejecting or requesting info without a reason', () => {
      const pipe = new ZodValidationPipe(adminVerificationDecisionSchema);
      expect(() => pipe.transform({ decision: 'rejected' })).toThrow(BadRequestException);
      expect(() => pipe.transform({ decision: 'info_requested', reason: '  ' })).toThrow(
        BadRequestException,
      );
      expect(pipe.transform({ decision: 'approved' })).toEqual({ decision: 'approved' });
    });

    it('approving sets verified_badge, starts document retention, audits and notifies the owner', async () => {
      const { controller, organization, document } = await decisionSetup();

      const result = await controller.decideVerification(
        admin,
        organization.id,
        { decision: 'approved' },
        '203.0.113.10',
      );

      expect(result.verificationStatus).toBe('approved');
      expect(result.verifiedBadge).toBe(true);
      expect(await findOrganization(organization.id)).toMatchObject({
        verificationStatus: 'approved',
        verifiedBadge: true,
        reviewedBy: admin.id,
        adminReviewReason: null,
      });

      const [retained] = await findDocuments(organization.id);
      expect(retained?.id).toBe(document.id);
      const retentionDays = (retained!.expiresRetentionAt!.getTime() - Date.now()) / 86_400_000;
      expect(retentionDays).toBeGreaterThan(364);
      expect(retentionDays).toBeLessThanOrEqual(366);

      const audit = await database.db.select().from(auditLogs);
      expect(audit).toMatchObject([
        {
          actorId: admin.id,
          action: 'org.verify.approve',
          targetType: 'organization',
          targetId: organization.id,
          reason: null,
          ipAddress: '203.0.113.10',
          metadata: {
            before: { verificationStatus: 'pending', verifiedBadge: false },
            after: { verificationStatus: 'approved', verifiedBadge: true },
          },
        },
      ]);

      const sent = await database.db.select().from(notifications);
      expect(sent).toMatchObject([
        {
          userId: recipient.id,
          eventType: 'verification_decision',
          titleEn: 'Organization verified',
          referenceType: 'organization',
          referenceId: organization.id,
          channelsDispatched: ['in_app'],
          isRead: false,
        },
      ]);
    });

    it('requesting info records the reason but does not start document retention', async () => {
      const { controller, organization } = await decisionSetup();
      const reason = 'Please upload a clearer registration certificate';

      const result = await controller.decideVerification(
        admin,
        organization.id,
        { decision: 'info_requested', reason },
        '203.0.113.10',
      );

      expect(result.verificationStatus).toBe('info_requested');
      expect(result.verifiedBadge).toBe(false);
      expect(result.adminReviewReason).toBe(reason);
      expect((await findDocuments(organization.id))[0]?.expiresRetentionAt).toBeNull();
      const [audit] = await database.db.select().from(auditLogs);
      expect(audit).toMatchObject({ action: 'org.verify.request_info', reason });
      const [notification] = await database.db.select().from(notifications);
      expect(notification?.bodyEn).toContain(reason);
    });

    it('returns 404 for an unknown organization and writes nothing', async () => {
      const { controller } = await decisionSetup();

      await expect(
        controller.decideVerification(
          admin,
          '00000000-0000-4000-8000-000000000000',
          { decision: 'approved' },
          null,
        ),
      ).rejects.toThrow(NotFoundException);
      expect(await database.db.select().from(auditLogs)).toHaveLength(0);
    });

    it('unlocks claiming once approved: the guard passes for the same recipient', async () => {
      const { controller, organization } = await decisionSetup();
      const guard = new VerifiedRecipientGuard(createDatabaseService(database));

      await expect(
        guard.canActivate(createHttpContext({ user: { ...recipient } })),
      ).rejects.toThrow(ForbiddenException);
      await controller.decideVerification(admin, organization.id, { decision: 'approved' }, null);
      await expect(guard.canActivate(createHttpContext({ user: { ...recipient } }))).resolves.toBe(
        true,
      );
    });
  });

  describe('Privacy / Signed URLs (NFR-12)', () => {
    it('denies non-admin users access to the signed-URL verification detail endpoint (403)', () => {
      const guard = new RolesGuard(new Reflector());
      const ctx = createHttpContext(
        { user: { ...recipient } },
        AdminController.prototype.getVerification,
        AdminController,
      );
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);

      const adminCtx = createHttpContext(
        { user: { ...admin } },
        AdminController.prototype.getVerification,
        AdminController,
      );
      expect(guard.canActivate(adminCtx)).toBe(true);
    });

    it('signs URLs for 15 minutes for active documents only', async () => {
      const organization = await createTestOrganization(database, recipient);
      const purged = await createTestDocument(database, organization.id, {
        purgedAt: new Date('2026-01-01T00:00:00Z'),
        createdAt: new Date('2026-01-01T00:00:00Z'),
      });
      const active = await createTestDocument(database, organization.id);
      const storage = createStorageMock();

      const detail = await organizationsService(storage).getVerificationDetail(organization.id);

      expect(storage.bucket.createSignedUrls).toHaveBeenCalledWith([active.filePath], 900);
      expect(detail.documents.map((doc) => doc.id)).toEqual([active.id, purged.id]);
      expect(detail.documents[0]?.signedUrl).toBe(`https://signed.example/${active.filePath}`);
      expect(detail.documents[1]?.signedUrl).toBeNull();
      expect(detail.owner).toMatchObject({
        id: recipient.id,
        name: 'Asha Shelter',
        status: 'active',
      });
    });

    it('returns 404 for an unknown organization', async () => {
      await expect(
        organizationsService().getVerificationDetail('00000000-0000-4000-8000-000000000000'),
      ).rejects.toThrow(NotFoundException);
    });
  });

  describe('Verification Document Retention (Sec 6.3)', () => {
    const daysFromNow = (days: number) => new Date(Date.now() + days * 86_400_000);

    async function seedRetention() {
      const organization = await createTestOrganization(database, recipient);
      const expired = await Promise.all([
        createTestDocument(database, organization.id, { expiresRetentionAt: daysFromNow(-2) }),
        createTestDocument(database, organization.id, { expiresRetentionAt: daysFromNow(-1) }),
      ]);
      const notYetDue = await createTestDocument(database, organization.id, {
        expiresRetentionAt: daysFromNow(1),
      });
      const underReview = await createTestDocument(database, organization.id);
      return { organization, expired, notYetDue, underReview };
    }

    it('purges expired files from the bucket and marks their rows purged', async () => {
      const { organization, expired } = await seedRetention();
      const storage = createStorageMock();

      const purged = await organizationsService(storage).purgeExpiredVerificationDocuments();

      expect(purged).toBe(2);
      expect(storage.bucket.remove).toHaveBeenCalledWith(expired.map((doc) => doc.filePath));
      const purgedIds = (await findDocuments(organization.id))
        .filter((doc) => doc.purgedAt !== null)
        .map((doc) => doc.id)
        .sort();
      expect(purgedIds).toEqual(expired.map((doc) => doc.id).sort());
    });

    it('leaves rows unpurged when the storage delete fails', async () => {
      const { organization } = await seedRetention();
      const storage = createStorageMock();
      storage.bucket.remove.mockResolvedValueOnce({ data: null, error: { message: 'down' } });

      expect(await organizationsService(storage).purgeExpiredVerificationDocuments()).toBe(0);
      expect((await findDocuments(organization.id)).every((doc) => doc.purgedAt === null)).toBe(
        true,
      );
    });
  });

  describe('Migration 0003 RLS Verification (NFR-12)', () => {
    const sql = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../../supabase/migrations/0003_organizations_and_verification.sql',
      ),
      'utf8',
    );

    it('enables RLS on organizations, documents, members, audit logs and notifications', () => {
      for (const table of [
        'organizations',
        'organization_documents',
        'organization_members',
        'audit_logs',
        'notifications',
      ]) {
        expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      }
    });

    it('restricts verification-docs storage reads to org members and admins', () => {
      expect(sql).toMatch(/ON storage\.objects\s+FOR SELECT\s+TO authenticated/);
      expect(sql).toContain("bucket_id = 'verification-docs'");
      expect(sql).toContain('prevent_audit_log_modification');
    });
  });
});

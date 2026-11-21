import fastifyMultipart from '@fastify/multipart';
import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  HttpException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type AuthenticatedUser, ERROR_CODES, MAX_DOCUMENT_SIZE_BYTES } from '@shareplate/common';
import { adminVerificationDecisionSchema } from '@shareplate/validations';
import Fastify, { type FastifyRequest } from 'fastify';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { VerifiedRecipientGuard } from '../src/common/guards/verified-recipient.guard';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import { DatabaseService } from '../src/database/database.service';
import { AdminController } from '../src/modules/admin/admin.controller';
import { OrganizationsController } from '../src/modules/organizations/organizations.controller';
import { OrganizationsService } from '../src/modules/organizations/organizations.service';

const ORG_ID = '11111111-1111-4111-8111-111111111111';

const recipient: AuthenticatedUser = {
  id: 'recipient-1',
  name: 'Asha Shelter',
  role: 'recipient',
  status: 'active',
  language: 'en',
};

const admin: AuthenticatedUser = {
  id: 'admin-1',
  name: 'Platform Admin',
  role: 'admin',
  status: 'active',
  language: 'en',
};

function pdfBuffer(sizeBytes: number): Buffer {
  const buffer = Buffer.alloc(sizeBytes);
  buffer.write('%PDF-1.7\n');
  return buffer;
}

function orgRow(overrides: Record<string, unknown> = {}) {
  return {
    id: ORG_ID,
    owner_user_id: recipient.id,
    org_role: 'recipient',
    name: 'Asha Shelter',
    org_type: 'shelter',
    registration_number: 'NGO-2024-001',
    contact_person_name: 'Rahima Begum',
    contact_phone: '+8801711000000',
    address_line: 'House 12, Road 5, Dhanmondi, Dhaka',
    area_id: null,
    lat: null,
    lng: null,
    estimated_beneficiaries: 120,
    verification_status: 'pending',
    verified_badge: false,
    admin_review_reason: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: '2026-11-18T08:00:00.000Z',
    updated_at: '2026-11-18T08:00:00.000Z',
    ...overrides,
  };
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
  describe('Organization Submission (FR-09, FR-13)', () => {
    it('creates a pending organization and an owner membership in one transaction', async () => {
      const clientQuery = vi.fn(async (sql: string) => {
        if (sql.includes('INSERT INTO public.organizations')) return { rows: [{ id: ORG_ID }] };
        if (sql.includes('FROM public.organizations o WHERE o.id')) return { rows: [orgRow()] };
        return { rows: [] };
      });
      const db = {
        withTransaction: vi.fn(async (fn: (client: unknown) => unknown) =>
          fn({ query: clientQuery }),
        ),
      } as unknown as DatabaseService;

      const result = await new OrganizationsService(db).createOrganization(recipient, {
        orgRole: 'recipient',
        name: 'Asha Shelter',
        orgType: 'shelter',
        registrationNumber: 'NGO-2024-001',
        contactPersonName: 'Rahima Begum',
        contactPhone: '+8801711000000',
        addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
        estimatedBeneficiaries: 120,
      });

      expect(result.verificationStatus).toBe('pending');
      expect(result.verifiedBadge).toBe(false);
      expect(result.memberRole).toBe('owner');
      const statements = clientQuery.mock.calls.map((c) => String(c[0]));
      expect(statements.some((s) => s.includes('INSERT INTO public.organization_members'))).toBe(
        true,
      );
    });

    it('rejects a second organization for the same user with 409 Conflict', async () => {
      const db = {
        withTransaction: vi.fn(async (fn: (client: unknown) => unknown) =>
          fn({ query: vi.fn().mockResolvedValue({ rows: [{ '?column?': 1 }] }) }),
        ),
      } as unknown as DatabaseService;

      await expect(
        new OrganizationsService(db).createOrganization(recipient, {
          orgRole: 'recipient',
          name: 'Asha Shelter Two',
          orgType: 'ngo',
          registrationNumber: 'NGO-2024-002',
          contactPersonName: 'Rahima Begum',
          contactPhone: '+8801711000000',
          addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects an organization role that does not match the account role', async () => {
      const db = { withTransaction: vi.fn() } as unknown as DatabaseService;

      await expect(
        new OrganizationsService(db).createOrganization(recipient, {
          orgRole: 'donor',
          name: 'Kacchi Bhai',
          orgType: 'restaurant',
          registrationNumber: 'TL-998877',
          contactPersonName: 'Manager',
          contactPhone: '+8801711000000',
          addressLine: 'Road 27, Gulshan, Dhaka',
        }),
      ).rejects.toThrow(BadRequestException);
      expect(db.withTransaction).not.toHaveBeenCalled();
    });
  });

  describe('Document Validation (FR-09, NFR-10)', () => {
    function uploadSetup(
      membership: Record<string, unknown> = {},
      { approvedMidUpload = false }: { approvedMidUpload?: boolean } = {},
    ) {
      const storage = createStorageMock();
      const query = vi.fn(async (sql: string, params: unknown[] = []) => {
        if (sql.includes('LEFT JOIN public.organization_members')) {
          return {
            rows: [
              {
                id: ORG_ID,
                verification_status: 'pending',
                org_role: 'recipient',
                member_role: 'owner',
                ...membership,
              },
            ],
          };
        }
        if (sql.includes('INSERT INTO public.organization_documents')) {
          if (approvedMidUpload) return { rows: [] };
          return {
            rows: [
              {
                id: 'doc-1',
                organization_id: params[0],
                document_type: params[1],
                file_path: params[2],
                file_name: params[3],
                mime_type: params[4],
                file_size_bytes: params[5],
                expires_retention_at: null,
                purged_at: null,
                created_at: '2026-11-18T08:00:00.000Z',
              },
            ],
          };
        }
        return { rows: [] };
      });
      const db = { query, supabaseAdmin: { storage } } as unknown as DatabaseService;
      const controller = new OrganizationsController(new OrganizationsService(db));
      return { controller, storage, query };
    }

    it('rejects an .exe disguised as a PDF with 400 UNSUPPORTED_FILE_TYPE', async () => {
      const { controller, storage } = uploadSetup();
      const exe = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00]); // "MZ" header

      await expect(
        controller.uploadDocument(
          recipient,
          ORG_ID,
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
      const { controller, storage } = uploadSetup();
      const tooLarge = Object.assign(new Error('request file too large'), {
        code: 'FST_REQ_FILE_TOO_LARGE',
      });

      await expect(
        controller.uploadDocument(
          recipient,
          ORG_ID,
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
      const { controller: direct, storage: directStorage } = uploadSetup();
      await expect(
        direct.uploadDocument(
          recipient,
          ORG_ID,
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
      expect(directStorage.bucket.upload).not.toHaveBeenCalled();
    });

    it('stores a valid 2 MB PDF in the private verification-docs bucket under the org folder', async () => {
      const { controller, storage } = uploadSetup();
      const twoMb = pdfBuffer(2 * 1024 * 1024);

      const doc = await controller.uploadDocument(
        recipient,
        ORG_ID,
        multipartRequest([
          { type: 'field', fieldname: 'documentType', value: 'registration_certificate' },
          { type: 'file', filename: 'certificate.pdf', toBuffer: async () => twoMb },
        ]),
      );

      expect(storage.from).toHaveBeenCalledWith('verification-docs');
      const [storedPath, storedBody, options] = storage.bucket.upload.mock.calls[0]!;
      expect(storedPath).toMatch(new RegExp(`^${ORG_ID}/[0-9a-f-]{36}\\.pdf$`));
      expect(storedBody).toBe(twoMb);
      expect(options).toMatchObject({ contentType: 'application/pdf', upsert: false });
      expect(doc).toMatchObject({
        documentType: 'registration_certificate',
        mimeType: 'application/pdf',
        fileSizeBytes: twoMb.length,
      });
      expect(twoMb.length).toBeLessThan(MAX_DOCUMENT_SIZE_BYTES);
    });

    it('rejects an unknown documentType field with 400', async () => {
      const { controller } = uploadSetup();
      await expect(
        controller.uploadDocument(
          recipient,
          ORG_ID,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'selfie' },
            { type: 'file', filename: 'c.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('returns 403 when uploading to another organization (NFR-12)', async () => {
      const { controller, storage } = uploadSetup({ member_role: null });
      await expect(
        controller.uploadDocument(
          recipient,
          ORG_ID,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'tax_id' },
            { type: 'file', filename: 'tax.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(storage.bucket.upload).not.toHaveBeenCalled();
    });

    it('gives a document added after a rejection the same 1-year retention (Sec 6.3)', async () => {
      const { controller, query } = uploadSetup({ verification_status: 'rejected' });
      await controller.uploadDocument(
        recipient,
        ORG_ID,
        multipartRequest([
          { type: 'field', fieldname: 'documentType', value: 'tax_id' },
          { type: 'file', filename: 'tax.pdf', toBuffer: async () => pdfBuffer(1024) },
        ]),
      );

      const insert = query.mock.calls.find(([sql]) =>
        String(sql).includes('INSERT INTO public.organization_documents'),
      )!;
      const sql = String(insert[0]).replace(/\s+/g, ' ');
      expect(sql).toContain(
        "WHEN o.verification_status = 'rejected' THEN COALESCE(o.reviewed_at, NOW()) + INTERVAL '1 year'",
      );
      expect(sql).toContain('FOR SHARE OF o');
      expect(insert[1]?.[6]).toEqual(['pending', 'info_requested', 'rejected']);
    });

    it('returns 409 and removes the stored file when the org is approved mid-upload', async () => {
      const { controller, storage } = uploadSetup({}, { approvedMidUpload: true });
      await expect(
        controller.uploadDocument(
          recipient,
          ORG_ID,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'tax_id' },
            { type: 'file', filename: 'tax.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow(ConflictException);

      const [storedPath] = storage.bucket.upload.mock.calls[0]!;
      expect(storage.bucket.remove).toHaveBeenCalledWith([storedPath]);
    });

    it('returns 409 when uploading to an already approved organization', async () => {
      const { controller } = uploadSetup({ verification_status: 'approved' });
      await expect(
        controller.uploadDocument(
          recipient,
          ORG_ID,
          multipartRequest([
            { type: 'field', fieldname: 'documentType', value: 'tax_id' },
            { type: 'file', filename: 'tax.pdf', toBuffer: async () => pdfBuffer(1024) },
          ]),
        ),
      ).rejects.toThrow(ConflictException);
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
      const storage = createStorageMock();
      const query = vi.fn(async (sql: string, params: unknown[] = []) => {
        if (sql.includes('LEFT JOIN public.organization_members')) {
          return {
            rows: [
              {
                id: ORG_ID,
                verification_status: 'pending',
                org_role: 'recipient',
                member_role: 'owner',
              },
            ],
          };
        }
        return {
          rows: [
            {
              id: 'doc-1',
              document_type: params[1],
              file_name: params[3],
              mime_type: params[4],
              file_size_bytes: params[5],
              created_at: '2026-11-18T08:00:00.000Z',
            },
          ],
        };
      });
      const controller = new OrganizationsController(
        new OrganizationsService({
          query,
          supabaseAdmin: { storage },
        } as unknown as DatabaseService),
      );

      const app = Fastify();
      await app.register(fastifyMultipart, {
        limits: { fileSize: MAX_DOCUMENT_SIZE_BYTES, files: 1, fields: 10 },
      });
      app.post('/upload', async (request, reply) => {
        try {
          return await controller.uploadDocument(recipient, ORG_ID, request);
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
    function guardFor(rows: unknown[]) {
      const db = { query: vi.fn().mockResolvedValue({ rows }) } as unknown as DatabaseService;
      return new VerifiedRecipientGuard(db);
    }

    it.each(['pending', 'rejected', 'info_requested'])(
      'blocks a Recipient whose organization is %s with 403 RECIPIENT_NOT_VERIFIED',
      async (status) => {
        const guard = guardFor([{ organization_id: ORG_ID, verification_status: status }]);
        await expect(
          guard.canActivate(createHttpContext({ user: { ...recipient } })),
        ).rejects.toMatchObject({
          status: 403,
          response: { errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED },
        });
      },
    );

    it('blocks a Recipient that has not submitted an organization', async () => {
      await expect(
        guardFor([]).canActivate(createHttpContext({ user: { ...recipient } })),
      ).rejects.toMatchObject({ response: { errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED } });
    });

    it('ignores verification state forged into token metadata', async () => {
      const forged = { ...recipient, organizationVerificationStatus: 'approved' as const };
      await expect(
        guardFor([{ organization_id: ORG_ID, verification_status: 'pending' }]).canActivate(
          createHttpContext({ user: forged }),
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('allows an approved Recipient and attaches the organization to req.user', async () => {
      const req = { user: { ...recipient } };
      const allowed = await guardFor([
        { organization_id: ORG_ID, verification_status: 'approved' },
      ]).canActivate(createHttpContext(req));

      expect(allowed).toBe(true);
      expect(req.user).toMatchObject({
        organizationId: ORG_ID,
        organizationVerificationStatus: 'approved',
      });
    });
  });

  describe('Admin Decision & Audit (FR-10, FR-12, FR-56, Sec 6.3)', () => {
    function decisionSetup(currentStatus = 'pending') {
      const clientQuery = vi.fn(async (sql: string, params: unknown[] = []) => {
        if (sql.includes('FOR UPDATE')) {
          return { rows: [orgRow({ verification_status: currentStatus })] };
        }
        if (sql.includes('FROM public.organizations o WHERE o.id')) {
          const decision = clientQuery.mock.calls.find((c) =>
            String(c[0]).includes('SET verification_status = $2'),
          )?.[1] as unknown[] | undefined;
          return {
            rows: [
              orgRow({
                verification_status: decision?.[1],
                verified_badge: decision?.[2],
                admin_review_reason: decision?.[3],
                reviewed_by: decision?.[4],
                reviewed_at: '2026-11-18T09:00:00.000Z',
              }),
            ],
          };
        }
        return { rows: [], params };
      });
      const db = {
        withTransaction: vi.fn(async (fn: (client: unknown) => unknown) =>
          fn({ query: clientQuery }),
        ),
      } as unknown as DatabaseService;
      const storage = createStorageMock();
      const controller = new AdminController(
        {} as never,
        new OrganizationsService({
          ...db,
          supabaseAdmin: { storage },
        } as unknown as DatabaseService),
      );
      const statementsMatching = (fragment: string) =>
        clientQuery.mock.calls.filter((c) => String(c[0]).includes(fragment));
      return { controller, statementsMatching };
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
      const { controller, statementsMatching } = decisionSetup();

      const result = await controller.decideVerification(
        admin,
        ORG_ID,
        { decision: 'approved' },
        '203.0.113.10',
      );

      expect(result.verificationStatus).toBe('approved');
      expect(result.verifiedBadge).toBe(true);

      const [, updateParams] = statementsMatching('SET verification_status = $2')[0]!;
      expect(updateParams).toEqual([ORG_ID, 'approved', true, null, admin.id]);

      expect(statementsMatching("expires_retention_at = NOW() + INTERVAL '1 year'")).toHaveLength(
        1,
      );

      const [, auditParams] = statementsMatching('INSERT INTO public.audit_logs')[0]!;
      expect(auditParams).toEqual([
        admin.id,
        'org.verify.approve',
        'organization',
        ORG_ID,
        null,
        JSON.stringify({
          label: 'Asha Shelter',
          before: { verificationStatus: 'pending', verifiedBadge: false },
          after: { verificationStatus: 'approved', verifiedBadge: true },
        }),
        '203.0.113.10',
      ]);

      const [notifySql, notifyParams] = statementsMatching('INSERT INTO public.notifications')[0]!;
      expect(notifySql).toContain("'verification_decision'");
      expect((notifyParams as unknown[])[0]).toBe(recipient.id);
    });

    it('requesting info records the reason but does not start document retention', async () => {
      const { controller, statementsMatching } = decisionSetup();
      const reason = 'Please upload a clearer registration certificate';

      const result = await controller.decideVerification(
        admin,
        ORG_ID,
        { decision: 'info_requested', reason },
        '203.0.113.10',
      );

      expect(result.verificationStatus).toBe('info_requested');
      expect(result.verifiedBadge).toBe(false);
      expect(result.adminReviewReason).toBe(reason);
      expect(statementsMatching('expires_retention_at')).toHaveLength(0);
      const [, auditParams] = statementsMatching('INSERT INTO public.audit_logs')[0]!;
      expect((auditParams as unknown[])[1]).toBe('org.verify.request_info');
    });

    it('unlocks claiming once approved: the guard passes for the same recipient', async () => {
      const db = {
        query: vi
          .fn()
          .mockResolvedValueOnce({
            rows: [{ organization_id: ORG_ID, verification_status: 'pending' }],
          })
          .mockResolvedValueOnce({
            rows: [{ organization_id: ORG_ID, verification_status: 'approved' }],
          }),
      } as unknown as DatabaseService;
      const guard = new VerifiedRecipientGuard(db);

      await expect(
        guard.canActivate(createHttpContext({ user: { ...recipient } })),
      ).rejects.toThrow(ForbiddenException);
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
      const storage = createStorageMock();
      const query = vi.fn(async (sql: string) => {
        if (sql.includes('FROM public.organizations o WHERE o.id')) return { rows: [orgRow()] };
        if (sql.includes('FROM public.users')) {
          return { rows: [{ id: recipient.id, name: 'Asha Shelter', email: null, phone: null }] };
        }
        if (sql.includes('FROM public.organization_documents')) {
          return {
            rows: [
              { id: 'doc-1', file_path: `${ORG_ID}/a.pdf`, purged_at: null },
              { id: 'doc-2', file_path: `${ORG_ID}/b.png`, purged_at: '2026-01-01T00:00:00.000Z' },
            ],
          };
        }
        return { rows: [] };
      });
      const service = new OrganizationsService({
        query,
        supabaseAdmin: { storage },
      } as unknown as DatabaseService);

      const detail = await service.getVerificationDetail(ORG_ID);

      expect(storage.bucket.createSignedUrls).toHaveBeenCalledWith([`${ORG_ID}/a.pdf`], 900);
      expect(detail.documents[0]?.signedUrl).toBe(`https://signed.example/${ORG_ID}/a.pdf`);
      expect(detail.documents[1]?.signedUrl).toBeNull();
    });
  });

  describe('Verification Document Retention (Sec 6.3)', () => {
    it('purges expired files from the bucket and marks their rows purged', async () => {
      const storage = createStorageMock();
      const query = vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            { id: 'doc-1', file_path: `${ORG_ID}/a.pdf` },
            { id: 'doc-2', file_path: `${ORG_ID}/b.png` },
          ],
        })
        .mockResolvedValueOnce({ rows: [] });
      const service = new OrganizationsService({
        query,
        supabaseAdmin: { storage },
      } as unknown as DatabaseService);

      const purged = await service.purgeExpiredVerificationDocuments();

      expect(purged).toBe(2);
      expect(storage.bucket.remove).toHaveBeenCalledWith([`${ORG_ID}/a.pdf`, `${ORG_ID}/b.png`]);
      expect(String(query.mock.calls[1]?.[0])).toContain('SET purged_at = NOW()');
      expect(query.mock.calls[1]?.[1]).toEqual([['doc-1', 'doc-2']]);
    });

    it('leaves rows unpurged when the storage delete fails', async () => {
      const storage = createStorageMock();
      storage.bucket.remove.mockResolvedValueOnce({ data: null, error: { message: 'down' } });
      const query = vi
        .fn()
        .mockResolvedValueOnce({ rows: [{ id: 'doc-1', file_path: `${ORG_ID}/a.pdf` }] });
      const service = new OrganizationsService({
        query,
        supabaseAdmin: { storage },
      } as unknown as DatabaseService);

      expect(await service.purgeExpiredVerificationDocuments()).toBe(0);
      expect(query).toHaveBeenCalledTimes(1);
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

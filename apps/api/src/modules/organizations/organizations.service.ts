import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  type AuthenticatedUser,
  detectMimeTypeFromMagicBytes,
  ERROR_CODES,
  type OrganizationDocumentType,
  type OrganizationRole,
  type OrganizationType,
  STORAGE_BUCKETS,
  validateUploadedFile,
  type VerificationDecision,
  type VerificationStatus,
  VERIFICATION_DOC_SIGNED_URL_TTL_SECONDS,
} from '@shareplate/common';
import {
  type AdminVerificationDecisionInput,
  type AdminVerificationQueueQuery,
  type CreateOrganizationInput,
  isOrganizationTypeAllowedForRole,
  type UpdateOrganizationInput,
} from '@shareplate/validations';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { recordAuditLog } from '../audit/audit-log';

export interface OrganizationRow {
  id: string;
  owner_user_id: string;
  org_role: OrganizationRole;
  name: string;
  org_type: OrganizationType;
  registration_number: string;
  contact_person_name: string;
  contact_phone: string;
  address_line: string;
  area_id: string | null;
  lat: number | null;
  lng: number | null;
  estimated_beneficiaries: number | null;
  verification_status: VerificationStatus;
  verified_badge: boolean;
  admin_review_reason: string | null;
  reviewed_by: string | null;
  reviewed_at: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
}

export interface OrganizationDocumentRow {
  id: string;
  organization_id: string;
  document_type: OrganizationDocumentType;
  file_path: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  expires_retention_at: string | Date | null;
  purged_at: string | Date | null;
  created_at: string | Date;
}

export interface DocumentUpload {
  documentType: OrganizationDocumentType;
  fileName: string;
  buffer: Buffer;
}

interface MembershipRow {
  id: string;
  verification_status: VerificationStatus;
  org_role: OrganizationRole;
  member_role: 'owner' | 'staff' | null;
}

const ORGANIZATION_COLUMNS = `
  o.id,
  o.owner_user_id,
  o.org_role,
  o.name,
  o.org_type,
  o.registration_number,
  o.contact_person_name,
  o.contact_phone,
  o.address_line,
  o.area_id,
  ST_Y(o.location::geometry) AS lat,
  ST_X(o.location::geometry) AS lng,
  o.estimated_beneficiaries,
  o.verification_status,
  o.verified_badge,
  o.admin_review_reason,
  o.reviewed_by,
  o.reviewed_at,
  o.created_at,
  o.updated_at`;

/** Statuses in which the owner may still edit details, upload documents and resubmit. */
const EDITABLE_STATUSES: VerificationStatus[] = ['pending', 'info_requested', 'rejected'];

const DOCUMENT_EXTENSIONS: Record<string, string> = {
  'application/pdf': 'pdf',
  'image/jpeg': 'jpg',
  'image/png': 'png',
};

const AUDIT_ACTIONS: Record<VerificationDecision, string> = {
  approved: 'org.verify.approve',
  rejected: 'org.verify.reject',
  info_requested: 'org.verify.request_info',
};

const PURGE_BATCH_SIZE = 500;

@Injectable()
export class OrganizationsService {
  private readonly logger = new Logger(OrganizationsService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async createOrganization(user: AuthenticatedUser, input: CreateOrganizationInput) {
    if (input.orgRole !== user.role) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: `A ${user.role} account can only submit a ${user.role} organization`,
      });
    }

    const hasCoords = input.lat !== undefined && input.lng !== undefined;

    try {
      const organization = await this.databaseService.withTransaction(async (client) => {
        const existing = await client.query(
          `SELECT 1 FROM public.organization_members WHERE user_id = $1 LIMIT 1`,
          [user.id],
        );
        if (existing.rows.length > 0) {
          throw this.organizationAlreadyExists();
        }

        const inserted = await client.query<{ id: string }>(
          `INSERT INTO public.organizations (
             owner_user_id, org_role, name, org_type, registration_number,
             contact_person_name, contact_phone, address_line, area_id, location,
             estimated_beneficiaries
           )
           VALUES (
             $1, $2, $3, $4, $5, $6, $7, $8, $9,
             CASE WHEN $10::boolean THEN ST_SetSRID(ST_MakePoint($11, $12), 4326)::geography ELSE NULL END,
             $13
           )
           RETURNING id`,
          [
            user.id,
            input.orgRole,
            input.name,
            input.orgType,
            input.registrationNumber,
            input.contactPersonName,
            input.contactPhone,
            input.addressLine,
            input.areaId ?? null,
            hasCoords,
            input.lng ?? 0,
            input.lat ?? 0,
            input.estimatedBeneficiaries ?? null,
          ],
        );
        const organizationId = inserted.rows[0]!.id;

        await client.query(
          `INSERT INTO public.organization_members (organization_id, user_id, member_role)
           VALUES ($1, $2, 'owner')`,
          [organizationId, user.id],
        );

        return this.findOrganizationOrFail(organizationId, client);
      });

      return { ...this.mapOrganization(organization), memberRole: 'owner' as const, documents: [] };
    } catch (error) {
      // uq_organization_members_user guards against two concurrent submissions
      if ((error as { code?: string }).code === '23505') {
        throw this.organizationAlreadyExists();
      }
      throw error;
    }
  }

  async getMyOrganization(user: AuthenticatedUser) {
    const result = await this.databaseService.query<
      OrganizationRow & { member_role: 'owner' | 'staff' }
    >(
      `SELECT ${ORGANIZATION_COLUMNS}, m.member_role
       FROM public.organization_members m
       JOIN public.organizations o ON o.id = m.organization_id
       WHERE m.user_id = $1
       LIMIT 1`,
      [user.id],
    );

    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException({
        errorCode: ERROR_CODES.NOT_FOUND,
        message: 'You have not submitted an organization for verification yet',
      });
    }

    const documents = await this.listDocuments(row.id);
    return {
      ...this.mapOrganization(row),
      memberRole: row.member_role,
      documents: documents.map((doc) => this.mapDocument(doc)),
    };
  }

  /**
   * Updates organization details and (re)submits it for review: the status returns to
   * `pending` and documents leave their post-decision retention window (FR-09, Sec 6.3).
   */
  async updateOrganization(
    user: AuthenticatedUser,
    organizationId: string,
    input: UpdateOrganizationInput,
  ) {
    const hasCoords = input.lat !== undefined && input.lng !== undefined;

    await this.databaseService.withTransaction(async (client) => {
      const membership = await this.getMembershipForUpdate(client, organizationId, user.id);
      if (membership.member_role !== 'owner') {
        throw new ForbiddenException({
          errorCode: ERROR_CODES.FORBIDDEN,
          message: 'Only the organization owner can update and resubmit it',
        });
      }
      this.assertEditable(membership.verification_status);

      if (input.orgType && !isOrganizationTypeAllowedForRole(input.orgType, membership.org_role)) {
        throw new BadRequestException({
          errorCode: ERROR_CODES.VALIDATION_ERROR,
          message: 'Organization type does not match the organization role',
          details: { orgType: ['Organization type does not match the organization role'] },
        });
      }

      await client.query(
        `UPDATE public.organizations
         SET name = COALESCE($2, name),
             org_type = COALESCE($3, org_type),
             registration_number = COALESCE($4, registration_number),
             contact_person_name = COALESCE($5, contact_person_name),
             contact_phone = COALESCE($6, contact_phone),
             address_line = COALESCE($7, address_line),
             area_id = CASE WHEN $8::boolean THEN $9::uuid ELSE area_id END,
             location = CASE
               WHEN $10::boolean THEN ST_SetSRID(ST_MakePoint($11, $12), 4326)::geography
               ELSE location
             END,
             estimated_beneficiaries = COALESCE($13, estimated_beneficiaries),
             verification_status = 'pending',
             verified_badge = FALSE,
             updated_at = NOW()
         WHERE id = $1`,
        [
          organizationId,
          input.name ?? null,
          input.orgType ?? null,
          input.registrationNumber ?? null,
          input.contactPersonName ?? null,
          input.contactPhone ?? null,
          input.addressLine ?? null,
          input.areaId !== undefined,
          input.areaId ?? null,
          hasCoords,
          input.lng ?? 0,
          input.lat ?? 0,
          input.estimatedBeneficiaries ?? null,
        ],
      );

      await client.query(
        `UPDATE public.organization_documents
         SET expires_retention_at = NULL
         WHERE organization_id = $1 AND purged_at IS NULL`,
        [organizationId],
      );
    });

    return this.getMyOrganization(user);
  }

  /**
   * Validates a verification document by its magic bytes and size, then stores it in the
   * private `verification-docs` bucket under `<organizationId>/` (FR-09, NFR-10, NFR-12).
   */
  async uploadDocument(user: AuthenticatedUser, organizationId: string, upload: DocumentUpload) {
    const membership = await this.getMembership(organizationId, user.id);
    this.assertEditable(membership.verification_status);

    const mimeType = detectMimeTypeFromMagicBytes(upload.buffer);
    if (!mimeType || !(ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(mimeType)) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.UNSUPPORTED_FILE_TYPE,
        message: `Unsupported file type. Allowed: ${ALLOWED_DOCUMENT_MIME_TYPES.join(', ')}`,
      });
    }

    const sizeCheck = validateUploadedFile(
      { mimeType, sizeBytes: upload.buffer.length },
      'document',
    );
    if (!sizeCheck.valid) {
      throw new BadRequestException({
        errorCode: sizeCheck.errorCode,
        message: sizeCheck.message,
      });
    }

    const filePath = `${organizationId}/${randomUUID()}.${DOCUMENT_EXTENSIONS[mimeType]}`;
    const storage = this.databaseService.supabaseAdmin.storage.from(
      STORAGE_BUCKETS.VERIFICATION_DOCS,
    );

    const { error: uploadError } = await storage.upload(filePath, upload.buffer, {
      contentType: mimeType,
      upsert: false,
    });
    if (uploadError) {
      this.logger.error(`Verification document upload failed: ${uploadError.message}`);
      throw new InternalServerErrorException({
        errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
        message: 'Failed to store the document, please try again',
      });
    }

    try {
      // The status is checked again in the same statement as the insert, with the organization
      // row share-locked, so a decision committed meanwhile is seen: no document lands on an
      // approved organization, and a document added after a rejection inherits that decision's
      // 1-year retention instead of never expiring (Sec 6.3).
      const inserted = await this.databaseService.query<OrganizationDocumentRow>(
        `INSERT INTO public.organization_documents (
           organization_id, document_type, file_path, file_name, mime_type, file_size_bytes,
           expires_retention_at
         )
         SELECT o.id, $2::text, $3::text, $4::text, $5::text, $6::int,
           CASE
             WHEN o.verification_status = 'rejected'
               THEN COALESCE(o.reviewed_at, NOW()) + INTERVAL '1 year'
           END
         FROM public.organizations o
         WHERE o.id = $1 AND o.verification_status = ANY($7::public.verification_status[])
         FOR SHARE OF o
         RETURNING *`,
        [
          organizationId,
          upload.documentType,
          filePath,
          upload.fileName.slice(0, 255) || 'document',
          mimeType,
          upload.buffer.length,
          EDITABLE_STATUSES,
        ],
      );
      const document = inserted.rows[0];
      if (!document) {
        throw this.organizationNotEditable();
      }
      return this.mapDocument(document);
    } catch (error) {
      await storage.remove([filePath]);
      throw error;
    }
  }

  async listVerificationQueue(query: AdminVerificationQueueQuery) {
    const filters = [query.status ?? null, query.orgRole ?? null];
    const where = `($1::public.verification_status IS NULL OR o.verification_status = $1)
       AND ($2::public.user_role IS NULL OR o.org_role = $2)`;

    const countRes = await this.databaseService.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM public.organizations o WHERE ${where}`,
      filters,
    );

    const rowsRes = await this.databaseService.query<
      OrganizationRow & {
        owner_name: string;
        owner_email: string | null;
        owner_phone: string | null;
        document_count: number;
      }
    >(
      `SELECT ${ORGANIZATION_COLUMNS},
         u.name AS owner_name,
         u.email AS owner_email,
         u.phone AS owner_phone,
         (SELECT COUNT(*)::int FROM public.organization_documents d
           WHERE d.organization_id = o.id AND d.purged_at IS NULL) AS document_count
       FROM public.organizations o
       JOIN public.users u ON u.id = o.owner_user_id
       WHERE ${where}
       ORDER BY
         CASE o.verification_status WHEN 'pending' THEN 0 WHEN 'info_requested' THEN 1 ELSE 2 END,
         o.updated_at ASC
       LIMIT $3 OFFSET $4`,
      [...filters, query.limit, (query.page - 1) * query.limit],
    );

    const totalItems = countRes.rows[0]?.total ?? 0;
    return {
      items: rowsRes.rows.map((row) => ({
        ...this.mapOrganization(row),
        owner: {
          id: row.owner_user_id,
          name: row.owner_name,
          email: row.owner_email,
          phone: row.owner_phone,
        },
        documentCount: row.document_count,
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }

  /**
   * Full organization details for review, with 15-minute signed URLs for each document
   * still held in the private bucket (FR-10, NFR-12).
   */
  async getVerificationDetail(organizationId: string) {
    const organization = await this.findOrganizationOrFail(organizationId);
    const ownerRes = await this.databaseService.query<{
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      status: string;
      created_at: string | Date;
    }>(`SELECT id, name, email, phone, status, created_at FROM public.users WHERE id = $1`, [
      organization.owner_user_id,
    ]);
    const documents = await this.listDocuments(organizationId);

    const signedUrls = new Map<string, string>();
    const activePaths = documents.filter((doc) => !doc.purged_at).map((doc) => doc.file_path);
    if (activePaths.length > 0) {
      const { data, error } = await this.databaseService.supabaseAdmin.storage
        .from(STORAGE_BUCKETS.VERIFICATION_DOCS)
        .createSignedUrls(activePaths, VERIFICATION_DOC_SIGNED_URL_TTL_SECONDS);
      if (error) {
        this.logger.error(`Failed to sign verification document URLs: ${error.message}`);
      }
      for (const item of data ?? []) {
        if (item.path && item.signedUrl) {
          signedUrls.set(item.path, item.signedUrl);
        }
      }
    }

    const signedUrlExpiresAt = new Date(
      Date.now() + VERIFICATION_DOC_SIGNED_URL_TTL_SECONDS * 1000,
    ).toISOString();
    const owner = ownerRes.rows[0];

    return {
      ...this.mapOrganization(organization),
      reviewedBy: organization.reviewed_by,
      owner: owner
        ? {
            id: owner.id,
            name: owner.name,
            email: owner.email,
            phone: owner.phone,
            status: owner.status,
            createdAt: owner.created_at,
          }
        : null,
      documents: documents.map((doc) => {
        const signedUrl = signedUrls.get(doc.file_path) ?? null;
        return {
          ...this.mapDocument(doc),
          signedUrl,
          signedUrlExpiresAt: signedUrl ? signedUrlExpiresAt : null,
        };
      }),
    };
  }

  /**
   * Records an admin verification decision atomically: status & badge, document retention,
   * an immutable audit log entry and an in-app notification to the owner
   * (FR-10, FR-12, FR-37, FR-56, Sec 6.3).
   */
  async decideVerification(
    admin: AuthenticatedUser,
    organizationId: string,
    input: AdminVerificationDecisionInput,
    ipAddress: string | null,
  ) {
    const reason = input.reason?.trim() || null;
    const approved = input.decision === 'approved';

    const updated = await this.databaseService.withTransaction(async (client) => {
      const currentRes = await client.query<OrganizationRow>(
        `SELECT ${ORGANIZATION_COLUMNS} FROM public.organizations o WHERE o.id = $1 FOR UPDATE`,
        [organizationId],
      );
      const current = currentRes.rows[0];
      if (!current) {
        throw this.organizationNotFound();
      }

      await client.query(
        `UPDATE public.organizations
         SET verification_status = $2,
             verified_badge = $3,
             admin_review_reason = $4,
             reviewed_by = $5,
             reviewed_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [organizationId, input.decision, approved, reason, admin.id],
      );

      // Documents are kept for 1 year after a final decision, then purged (Sec 6.3)
      if (input.decision !== 'info_requested') {
        await client.query(
          `UPDATE public.organization_documents
           SET expires_retention_at = NOW() + INTERVAL '1 year'
           WHERE organization_id = $1 AND purged_at IS NULL`,
          [organizationId],
        );
      }

      await recordAuditLog(client, {
        actorId: admin.id,
        action: AUDIT_ACTIONS[input.decision],
        targetType: 'organization',
        targetId: organizationId,
        reason,
        metadata: {
          label: current.name,
          before: {
            verificationStatus: current.verification_status,
            verifiedBadge: current.verified_badge,
          },
          after: { verificationStatus: input.decision, verifiedBadge: approved },
        },
        ipAddress,
      });

      await this.insertDecisionNotification(client, current, input.decision, reason);

      return this.findOrganizationOrFail(organizationId, client);
    });

    return this.mapOrganization(updated);
  }

  /**
   * Deletes verification documents whose 1-year retention has elapsed from the private
   * bucket and marks their rows purged (Sec 6.3). Returns the number of files purged.
   */
  async purgeExpiredVerificationDocuments(): Promise<number> {
    let purged = 0;

    for (;;) {
      const due = await this.databaseService.query<{ id: string; file_path: string }>(
        `SELECT id, file_path
         FROM public.organization_documents
         WHERE purged_at IS NULL
           AND expires_retention_at IS NOT NULL
           AND expires_retention_at < NOW()
         ORDER BY expires_retention_at ASC
         LIMIT $1`,
        [PURGE_BATCH_SIZE],
      );
      if (due.rows.length === 0) {
        break;
      }

      const { error } = await this.databaseService.supabaseAdmin.storage
        .from(STORAGE_BUCKETS.VERIFICATION_DOCS)
        .remove(due.rows.map((row) => row.file_path));
      if (error) {
        this.logger.error(`Failed to purge verification documents: ${error.message}`);
        break;
      }

      await this.databaseService.query(
        `UPDATE public.organization_documents
         SET purged_at = NOW()
         WHERE id = ANY($1::uuid[])`,
        [due.rows.map((row) => row.id)],
      );
      purged += due.rows.length;

      if (due.rows.length < PURGE_BATCH_SIZE) {
        break;
      }
    }

    return purged;
  }

  private async insertDecisionNotification(
    client: PoolClient,
    organization: OrganizationRow,
    decision: VerificationDecision,
    reason: string | null,
  ) {
    const name = organization.name;
    const copy: Record<
      VerificationDecision,
      { titleEn: string; titleBn: string; bodyEn: string; bodyBn: string }
    > = {
      approved: {
        titleEn: 'Organization verified',
        titleBn: 'সংস্থা যাচাই সম্পন্ন হয়েছে',
        bodyEn:
          organization.org_role === 'donor'
            ? `"${name}" has been approved. You can now post surplus food and show the Verified badge.`
            : `"${name}" has been approved and now shows the Verified badge.`,
        bodyBn:
          organization.org_role === 'donor'
            ? `"${name}" অনুমোদিত হয়েছে। আপনি এখন অতিরিক্ত খাবার পোস্ট করতে পারবেন এবং যাচাইকৃত ব্যাজ দেখাবে।`
            : `"${name}" অনুমোদিত হয়েছে এবং এখন যাচাইকৃত ব্যাজ দেখাবে।`,
      },
      rejected: {
        titleEn: 'Verification rejected',
        titleBn: 'যাচাইকরণ প্রত্যাখ্যাত হয়েছে',
        bodyEn: `Verification for "${name}" was rejected. Reason: ${reason}`,
        bodyBn: `"${name}" এর যাচাইকরণ প্রত্যাখ্যাত হয়েছে। কারণ: ${reason}`,
      },
      info_requested: {
        titleEn: 'More information requested',
        titleBn: 'আরও তথ্য প্রয়োজন',
        bodyEn: `An administrator needs more information to verify "${name}": ${reason}`,
        bodyBn: `"${name}" যাচাই করতে আরও তথ্য প্রয়োজন: ${reason}`,
      },
    };
    const message = copy[decision];

    // Email delivery (FR-38) needs the transactional email provider from Spec 07.
    await client.query(
      `INSERT INTO public.notifications (
         user_id, event_type, title_en, title_bn, body_en, body_bn,
         reference_type, reference_id, channels_dispatched
       )
       VALUES ($1, 'verification_decision', $2, $3, $4, $5, 'organization', $6, '{in_app}')`,
      [
        organization.owner_user_id,
        message.titleEn,
        message.titleBn,
        message.bodyEn,
        message.bodyBn,
        organization.id,
      ],
    );
  }

  private async findOrganizationOrFail(
    organizationId: string,
    client: Pick<DatabaseService, 'query'> = this.databaseService,
  ): Promise<OrganizationRow> {
    const result = await client.query<OrganizationRow>(
      `SELECT ${ORGANIZATION_COLUMNS} FROM public.organizations o WHERE o.id = $1`,
      [organizationId],
    );
    const row = result.rows[0];
    if (!row) {
      throw this.organizationNotFound();
    }
    return row;
  }

  private async listDocuments(organizationId: string): Promise<OrganizationDocumentRow[]> {
    const result = await this.databaseService.query<OrganizationDocumentRow>(
      `SELECT * FROM public.organization_documents
       WHERE organization_id = $1
       ORDER BY created_at DESC`,
      [organizationId],
    );
    return result.rows;
  }

  private async getMembership(organizationId: string, userId: string): Promise<MembershipRow> {
    return this.resolveMembership(
      await this.databaseService.query<MembershipRow>(this.membershipSql(''), [
        organizationId,
        userId,
      ]),
    );
  }

  private async getMembershipForUpdate(
    client: PoolClient,
    organizationId: string,
    userId: string,
  ): Promise<MembershipRow> {
    return this.resolveMembership(
      await client.query<MembershipRow>(this.membershipSql('FOR UPDATE OF o'), [
        organizationId,
        userId,
      ]),
    );
  }

  private membershipSql(lockClause: string): string {
    return `SELECT o.id, o.verification_status, o.org_role, m.member_role
       FROM public.organizations o
       LEFT JOIN public.organization_members m
         ON m.organization_id = o.id AND m.user_id = $2
       WHERE o.id = $1
       ${lockClause}`;
  }

  private resolveMembership(result: { rows: MembershipRow[] }): MembershipRow {
    const row = result.rows[0];
    if (!row) {
      throw this.organizationNotFound();
    }
    if (!row.member_role) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'You are not a member of this organization',
      });
    }
    return row;
  }

  private assertEditable(status: VerificationStatus) {
    if (!EDITABLE_STATUSES.includes(status)) {
      throw this.organizationNotEditable();
    }
  }

  private organizationNotEditable() {
    return new ConflictException({
      errorCode: ERROR_CODES.CONFLICT,
      message: 'Approved organizations cannot be changed. Contact support to update details.',
    });
  }

  private organizationNotFound() {
    return new NotFoundException({
      errorCode: ERROR_CODES.NOT_FOUND,
      message: 'Organization not found',
    });
  }

  private organizationAlreadyExists() {
    return new ConflictException({
      errorCode: ERROR_CODES.CONFLICT,
      message: 'You have already submitted an organization',
    });
  }

  private mapOrganization(row: OrganizationRow) {
    return {
      id: row.id,
      ownerUserId: row.owner_user_id,
      orgRole: row.org_role,
      name: row.name,
      orgType: row.org_type,
      registrationNumber: row.registration_number,
      contactPersonName: row.contact_person_name,
      contactPhone: row.contact_phone,
      addressLine: row.address_line,
      areaId: row.area_id,
      lat: row.lat,
      lng: row.lng,
      estimatedBeneficiaries: row.estimated_beneficiaries,
      verificationStatus: row.verification_status,
      verifiedBadge: row.verified_badge,
      adminReviewReason: row.admin_review_reason,
      reviewedAt: row.reviewed_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapDocument(row: OrganizationDocumentRow) {
    return {
      id: row.id,
      documentType: row.document_type,
      fileName: row.file_name,
      mimeType: row.mime_type,
      fileSizeBytes: row.file_size_bytes,
      expiresRetentionAt: row.expires_retention_at,
      purgedAt: row.purged_at,
      createdAt: row.created_at,
    };
  }
}

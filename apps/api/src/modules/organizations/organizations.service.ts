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
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { isUniqueViolation } from '../../database/database.errors';
import { DatabaseService, type DatabaseExecutor } from '../../database/database.service';
import {
  auditLogs,
  type NewNotification,
  notifications,
  type Organization,
  type OrganizationDocument,
  organizationDocuments,
  organizationMembers,
  organizations,
  users,
} from '../../database/schema';

type DocumentMimeType = (typeof ALLOWED_DOCUMENT_MIME_TYPES)[number];

export interface DocumentUpload {
  documentType: OrganizationDocumentType;
  fileName: string;
  buffer: Buffer;
}

/** Statuses in which the owner may still edit details, upload documents and resubmit. */
const EDITABLE_STATUSES: VerificationStatus[] = ['pending', 'info_requested', 'rejected'];

const DOCUMENT_EXTENSIONS: Record<DocumentMimeType, string> = {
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

function isAllowedDocumentMimeType(mimeType: string | null): mimeType is DocumentMimeType {
  return mimeType !== null && (ALLOWED_DOCUMENT_MIME_TYPES as readonly string[]).includes(mimeType);
}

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

    try {
      const organization = await this.databaseService.db.transaction(async (tx) => {
        const [existing] = await tx
          .select({ userId: organizationMembers.userId })
          .from(organizationMembers)
          .where(eq(organizationMembers.userId, user.id))
          .limit(1);
        if (existing) {
          throw this.organizationAlreadyExists();
        }

        const [created] = await tx
          .insert(organizations)
          .values({
            ownerUserId: user.id,
            orgRole: input.orgRole,
            name: input.name,
            orgType: input.orgType,
            registrationNumber: input.registrationNumber,
            contactPersonName: input.contactPersonName,
            contactPhone: input.contactPhone,
            addressLine: input.addressLine,
            areaId: input.areaId,
            location:
              input.lat !== undefined && input.lng !== undefined
                ? { lat: input.lat, lng: input.lng }
                : undefined,
            estimatedBeneficiaries: input.estimatedBeneficiaries,
          })
          .returning();

        await tx
          .insert(organizationMembers)
          .values({ organizationId: created.id, userId: user.id, memberRole: 'owner' });

        return created;
      });

      return { ...this.mapOrganization(organization), memberRole: 'owner' as const, documents: [] };
    } catch (error) {
      // uq_organization_members_user guards against two concurrent submissions
      if (isUniqueViolation(error)) {
        throw this.organizationAlreadyExists();
      }
      throw error;
    }
  }

  async getMyOrganization(user: AuthenticatedUser) {
    const membership = await this.databaseService.db.query.organizationMembers.findFirst({
      where: eq(organizationMembers.userId, user.id),
      with: {
        organization: {
          with: { documents: { orderBy: desc(organizationDocuments.createdAt) } },
        },
      },
    });

    if (!membership) {
      throw new NotFoundException({
        errorCode: ERROR_CODES.NOT_FOUND,
        message: 'You have not submitted an organization for verification yet',
      });
    }

    const { documents, ...organization } = membership.organization;
    return {
      ...this.mapOrganization(organization),
      memberRole: membership.memberRole,
      documents: documents.map((doc) => this.mapDocument(doc)),
    };
  }

  /**
   * Updates organization details and (re)submits it for review: the status returns to
   * `pending` and documents leave their post-decision retention window (FR-09, Sec 6.3).
   * Fields left `undefined` in the input keep their stored values.
   */
  async updateOrganization(
    user: AuthenticatedUser,
    organizationId: string,
    input: UpdateOrganizationInput,
  ) {
    await this.databaseService.db.transaction(async (tx) => {
      const membership = await this.getMembership(tx, organizationId, user.id, { lock: true });
      if (membership.memberRole !== 'owner') {
        throw new ForbiddenException({
          errorCode: ERROR_CODES.FORBIDDEN,
          message: 'Only the organization owner can update and resubmit it',
        });
      }
      this.assertEditable(membership.verificationStatus);

      if (input.orgType && !isOrganizationTypeAllowedForRole(input.orgType, membership.orgRole)) {
        throw new BadRequestException({
          errorCode: ERROR_CODES.VALIDATION_ERROR,
          message: 'Organization type does not match the organization role',
          details: { orgType: ['Organization type does not match the organization role'] },
        });
      }

      await tx
        .update(organizations)
        .set({
          name: input.name,
          orgType: input.orgType,
          registrationNumber: input.registrationNumber,
          contactPersonName: input.contactPersonName,
          contactPhone: input.contactPhone,
          addressLine: input.addressLine,
          areaId: input.areaId,
          location:
            input.lat !== undefined && input.lng !== undefined
              ? { lat: input.lat, lng: input.lng }
              : undefined,
          estimatedBeneficiaries: input.estimatedBeneficiaries,
          verificationStatus: 'pending',
          verifiedBadge: false,
        })
        .where(eq(organizations.id, organizationId));

      await tx
        .update(organizationDocuments)
        .set({ expiresRetentionAt: null })
        .where(
          and(
            eq(organizationDocuments.organizationId, organizationId),
            isNull(organizationDocuments.purgedAt),
          ),
        );
    });

    return this.getMyOrganization(user);
  }

  /**
   * Validates a verification document by its magic bytes and size, then stores it in the
   * private `verification-docs` bucket under `<organizationId>/` (FR-09, NFR-10, NFR-12).
   */
  async uploadDocument(user: AuthenticatedUser, organizationId: string, upload: DocumentUpload) {
    const membership = await this.getMembership(this.databaseService.db, organizationId, user.id);
    this.assertEditable(membership.verificationStatus);

    const mimeType = detectMimeTypeFromMagicBytes(upload.buffer);
    if (!isAllowedDocumentMimeType(mimeType)) {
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
      const [document] = await this.databaseService.db
        .insert(organizationDocuments)
        .values({
          organizationId,
          documentType: upload.documentType,
          filePath,
          fileName: upload.fileName.slice(0, 255) || 'document',
          mimeType,
          fileSizeBytes: upload.buffer.length,
        })
        .returning();
      return this.mapDocument(document);
    } catch (error) {
      await storage.remove([filePath]);
      throw error;
    }
  }

  async listVerificationQueue(query: AdminVerificationQueueQuery) {
    const { db } = this.databaseService;
    const filters = and(
      query.status ? eq(organizations.verificationStatus, query.status) : undefined,
      query.orgRole ? eq(organizations.orgRole, query.orgRole) : undefined,
    );

    // With a status filter the priority is constant, so ordering by updated_at alone lets
    // idx_organizations_verification_queue return the page without sorting.
    const order = query.status
      ? [asc(organizations.updatedAt)]
      : [
          sql`CASE ${organizations.verificationStatus}
            WHEN 'pending' THEN 0 WHEN 'info_requested' THEN 1 ELSE 2 END`,
          asc(organizations.updatedAt),
        ];

    const [totalItems, rows] = await Promise.all([
      db.$count(organizations, filters),
      db
        .select({
          organization: organizations,
          owner: { id: users.id, name: users.name, email: users.email, phone: users.phone },
          documentCount: db.$count(
            organizationDocuments,
            and(
              eq(organizationDocuments.organizationId, organizations.id),
              isNull(organizationDocuments.purgedAt),
            ),
          ),
        })
        .from(organizations)
        .innerJoin(users, eq(users.id, organizations.ownerUserId))
        .where(filters)
        .orderBy(...order)
        .limit(query.limit)
        .offset((query.page - 1) * query.limit),
    ]);

    return {
      items: rows.map((row) => ({
        ...this.mapOrganization(row.organization),
        owner: row.owner,
        documentCount: row.documentCount,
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
    const organization = await this.databaseService.db.query.organizations.findFirst({
      where: eq(organizations.id, organizationId),
      with: {
        owner: {
          columns: {
            id: true,
            name: true,
            email: true,
            phone: true,
            status: true,
            createdAt: true,
          },
        },
        documents: { orderBy: desc(organizationDocuments.createdAt) },
      },
    });
    if (!organization) {
      throw this.organizationNotFound();
    }

    const { owner, documents } = organization;
    const signedUrls = new Map<string, string>();
    const activePaths = documents.filter((doc) => !doc.purgedAt).map((doc) => doc.filePath);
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

    return {
      ...this.mapOrganization(organization),
      reviewedBy: organization.reviewedBy,
      owner,
      documents: documents.map((doc) => {
        const signedUrl = signedUrls.get(doc.filePath) ?? null;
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

    const updated = await this.databaseService.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(organizations)
        .where(eq(organizations.id, organizationId))
        .for('update');
      if (!current) {
        throw this.organizationNotFound();
      }

      const [organization] = await tx
        .update(organizations)
        .set({
          verificationStatus: input.decision,
          verifiedBadge: approved,
          adminReviewReason: reason,
          reviewedBy: admin.id,
          reviewedAt: sql`now()`,
        })
        .where(eq(organizations.id, organizationId))
        .returning();

      // Documents are kept for 1 year after a final decision, then purged (Sec 6.3)
      if (input.decision !== 'info_requested') {
        await tx
          .update(organizationDocuments)
          .set({ expiresRetentionAt: sql`now() + interval '1 year'` })
          .where(
            and(
              eq(organizationDocuments.organizationId, organizationId),
              isNull(organizationDocuments.purgedAt),
            ),
          );
      }

      await tx.insert(auditLogs).values({
        actorId: admin.id,
        action: AUDIT_ACTIONS[input.decision],
        targetType: 'organization',
        targetId: organizationId,
        reason,
        metadata: {
          before: {
            verificationStatus: current.verificationStatus,
            verifiedBadge: current.verifiedBadge,
          },
          after: { verificationStatus: input.decision, verifiedBadge: approved },
        },
        ipAddress,
      });

      await tx
        .insert(notifications)
        .values(this.buildDecisionNotification(current, input.decision, reason));

      return organization;
    });

    return this.mapOrganization(updated);
  }

  /**
   * Deletes verification documents whose 1-year retention has elapsed from the private
   * bucket and marks their rows purged (Sec 6.3). Returns the number of files purged.
   */
  async purgeExpiredVerificationDocuments(): Promise<number> {
    const { db } = this.databaseService;
    let purged = 0;

    for (;;) {
      // The first two conditions match the partial index idx_organization_documents_retention
      const due = await db
        .select({ id: organizationDocuments.id, filePath: organizationDocuments.filePath })
        .from(organizationDocuments)
        .where(
          and(
            isNull(organizationDocuments.purgedAt),
            isNotNull(organizationDocuments.expiresRetentionAt),
            lt(organizationDocuments.expiresRetentionAt, sql`now()`),
          ),
        )
        .orderBy(asc(organizationDocuments.expiresRetentionAt))
        .limit(PURGE_BATCH_SIZE);
      if (due.length === 0) {
        break;
      }

      const { error } = await this.databaseService.supabaseAdmin.storage
        .from(STORAGE_BUCKETS.VERIFICATION_DOCS)
        .remove(due.map((row) => row.filePath));
      if (error) {
        this.logger.error(`Failed to purge verification documents: ${error.message}`);
        break;
      }

      await db
        .update(organizationDocuments)
        .set({ purgedAt: sql`now()` })
        .where(
          inArray(
            organizationDocuments.id,
            due.map((row) => row.id),
          ),
        );
      purged += due.length;

      if (due.length < PURGE_BATCH_SIZE) {
        break;
      }
    }

    return purged;
  }

  private buildDecisionNotification(
    organization: Organization,
    decision: VerificationDecision,
    reason: string | null,
  ): NewNotification {
    const name = organization.name;
    const copy: Record<
      VerificationDecision,
      { titleEn: string; titleBn: string; bodyEn: string; bodyBn: string }
    > = {
      approved: {
        titleEn: 'Organization verified',
        titleBn: 'সংস্থা যাচাই সম্পন্ন হয়েছে',
        bodyEn: `"${name}" has been approved and now shows the Verified badge.`,
        bodyBn: `"${name}" অনুমোদিত হয়েছে এবং এখন যাচাইকৃত ব্যাজ দেখাবে।`,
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

    // Email delivery (FR-38) needs the transactional email provider from Spec 07.
    return {
      userId: organization.ownerUserId,
      eventType: 'verification_decision',
      ...copy[decision],
      referenceType: 'organization',
      referenceId: organization.id,
      channelsDispatched: ['in_app'],
    };
  }

  /**
   * The organization's status and role with the user's membership role, or `null`
   * `memberRole` when the user is not a member. `lock` holds the organization row until
   * the surrounding transaction ends.
   */
  private async getMembership(
    executor: DatabaseExecutor,
    organizationId: string,
    userId: string,
    { lock = false }: { lock?: boolean } = {},
  ) {
    const query = executor
      .select({
        id: organizations.id,
        verificationStatus: organizations.verificationStatus,
        orgRole: organizations.orgRole,
        memberRole: organizationMembers.memberRole,
      })
      .from(organizations)
      .leftJoin(
        organizationMembers,
        and(
          eq(organizationMembers.organizationId, organizations.id),
          eq(organizationMembers.userId, userId),
        ),
      )
      .where(eq(organizations.id, organizationId));
    const [membership] = await (lock ? query.for('update', { of: organizations }) : query);

    if (!membership) {
      throw this.organizationNotFound();
    }
    if (!membership.memberRole) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'You are not a member of this organization',
      });
    }
    return membership;
  }

  private assertEditable(status: VerificationStatus) {
    if (!EDITABLE_STATUSES.includes(status)) {
      throw new ConflictException({
        errorCode: ERROR_CODES.CONFLICT,
        message: 'Approved organizations cannot be changed. Contact support to update details.',
      });
    }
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

  private mapOrganization(row: Organization) {
    return {
      id: row.id,
      ownerUserId: row.ownerUserId,
      orgRole: row.orgRole,
      name: row.name,
      orgType: row.orgType,
      registrationNumber: row.registrationNumber,
      contactPersonName: row.contactPersonName,
      contactPhone: row.contactPhone,
      addressLine: row.addressLine,
      areaId: row.areaId,
      lat: row.location?.lat ?? null,
      lng: row.location?.lng ?? null,
      estimatedBeneficiaries: row.estimatedBeneficiaries,
      verificationStatus: row.verificationStatus,
      verifiedBadge: row.verifiedBadge,
      adminReviewReason: row.adminReviewReason,
      reviewedAt: row.reviewedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private mapDocument(row: OrganizationDocument) {
    return {
      id: row.id,
      documentType: row.documentType,
      fileName: row.fileName,
      mimeType: row.mimeType,
      fileSizeBytes: row.fileSizeBytes,
      expiresRetentionAt: row.expiresRetentionAt,
      purgedAt: row.purgedAt,
      createdAt: row.createdAt,
    };
  }
}

import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  DONOR_ORGANIZATION_TYPES,
  MAX_DOCUMENT_SIZE_BYTES,
  ORGANIZATION_DOCUMENT_TYPES,
  ORGANIZATION_ROLES,
  ORGANIZATION_TYPES,
  type OrganizationRole,
  RECIPIENT_ORGANIZATION_TYPES,
} from '@shareplate/common';
import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  pgView,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { userRoleEnum, verificationStatusEnum } from './enums.schema';
import { geographyPoint } from './geography.type';
import { areas } from './reference-data.schema';
import { sqlValueList } from './sql.utils';
import { users } from './users.schema';

// Organizations, verification documents and members from migration 0003 (FR-09 to FR-13)

export const ORGANIZATION_MEMBER_ROLES = ['owner', 'staff'] as const;
export type OrganizationMemberRole = (typeof ORGANIZATION_MEMBER_ROLES)[number];

export const organizations = pgTable(
  'organizations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    ownerUserId: uuid('owner_user_id').notNull(),
    orgRole: userRoleEnum('org_role').$type<OrganizationRole>().notNull(),
    name: text('name').notNull(),
    orgType: text('org_type', { enum: ORGANIZATION_TYPES }).notNull(),
    registrationNumber: text('registration_number').notNull(),
    contactPersonName: text('contact_person_name').notNull(),
    contactPhone: text('contact_phone').notNull(),
    addressLine: text('address_line').notNull(),
    areaId: uuid('area_id'),
    location: geographyPoint('location'),
    estimatedBeneficiaries: integer('estimated_beneficiaries'),
    verificationStatus: verificationStatusEnum('verification_status').notNull().default('pending'),
    verifiedBadge: boolean('verified_badge').notNull().default(false),
    adminReviewReason: text('admin_review_reason'),
    reviewedBy: uuid('reviewed_by'),
    reviewedAt: timestamp('reviewed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (table) => [
    foreignKey({
      name: 'organizations_owner_user_id_fkey',
      columns: [table.ownerUserId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'organizations_area_id_fkey',
      columns: [table.areaId],
      foreignColumns: [areas.id],
    }).onDelete('set null'),
    foreignKey({
      name: 'organizations_reviewed_by_fkey',
      columns: [table.reviewedBy],
      foreignColumns: [users.id],
    }).onDelete('set null'),
    check(
      'organizations_org_role_check',
      sql`${table.orgRole} IN (${sqlValueList(ORGANIZATION_ROLES)})`,
    ),
    check('organizations_name_check', sql`char_length(trim(${table.name})) BETWEEN 2 AND 150`),
    check(
      'organizations_org_type_check',
      sql`${table.orgType} IN (${sqlValueList(ORGANIZATION_TYPES)})`,
    ),
    check(
      'organizations_estimated_beneficiaries_check',
      sql`${table.estimatedBeneficiaries} IS NULL OR ${table.estimatedBeneficiaries} > 0`,
    ),
    check(
      'org_type_matches_role',
      sql`(${table.orgRole} = 'recipient' AND ${table.orgType} IN (${sqlValueList(RECIPIENT_ORGANIZATION_TYPES)}))
        OR (${table.orgRole} = 'donor' AND ${table.orgType} IN (${sqlValueList(DONOR_ORGANIZATION_TYPES)}))`,
    ),
    check(
      'verified_badge_requires_approval',
      sql`${table.verifiedBadge} = FALSE OR ${table.verificationStatus} = 'approved'`,
    ),
    index('idx_organizations_owner').on(table.ownerUserId),
    index('idx_organizations_area').on(table.areaId),
    index('idx_organizations_reviewed_by').on(table.reviewedBy),
    // Admin queue: one status, oldest first, plus the dashboard's pending count (FR-10)
    index('idx_organizations_verification_queue').on(table.verificationStatus, table.updatedAt),
  ],
).enableRLS();

export const organizationDocuments = pgTable(
  'organization_documents',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    organizationId: uuid('organization_id').notNull(),
    documentType: text('document_type', { enum: ORGANIZATION_DOCUMENT_TYPES }).notNull(),
    filePath: text('file_path').notNull().unique('organization_documents_file_path_key'),
    fileName: text('file_name').notNull(),
    mimeType: text('mime_type', { enum: ALLOWED_DOCUMENT_MIME_TYPES }).notNull(),
    fileSizeBytes: integer('file_size_bytes').notNull(),
    // Set to reviewed_at + 1 year on approval/rejection; cleared again if the org resubmits
    expiresRetentionAt: timestamp('expires_retention_at', { withTimezone: true }),
    // Set once the retention job has deleted the file from the verification-docs bucket
    purgedAt: timestamp('purged_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'organization_documents_organization_id_fkey',
      columns: [table.organizationId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    check(
      'organization_documents_document_type_check',
      sql`${table.documentType} IN (${sqlValueList(ORGANIZATION_DOCUMENT_TYPES)})`,
    ),
    check(
      'organization_documents_mime_type_check',
      sql`${table.mimeType} IN (${sqlValueList(ALLOWED_DOCUMENT_MIME_TYPES)})`,
    ),
    check(
      'organization_documents_file_size_bytes_check',
      sql`${table.fileSizeBytes} > 0 AND ${table.fileSizeBytes} <= ${sql.raw(String(MAX_DOCUMENT_SIZE_BYTES))}`,
    ),
    index('idx_organization_documents_org').on(
      table.organizationId,
      table.createdAt.desc().nullsFirst(),
    ),
    // Daily retention purge (Sec 6.3)
    index('idx_organization_documents_retention')
      .on(table.expiresRetentionAt)
      .where(sql`${table.purgedAt} IS NULL AND ${table.expiresRetentionAt} IS NOT NULL`),
  ],
).enableRLS();

export const organizationMembers = pgTable(
  'organization_members',
  {
    organizationId: uuid('organization_id').notNull(),
    userId: uuid('user_id').notNull(),
    memberRole: text('member_role', { enum: ORGANIZATION_MEMBER_ROLES }).notNull().default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({
      name: 'organization_members_pkey',
      columns: [table.organizationId, table.userId],
    }),
    foreignKey({
      name: 'organization_members_organization_id_fkey',
      columns: [table.organizationId],
      foreignColumns: [organizations.id],
    }).onDelete('cascade'),
    foreignKey({
      name: 'organization_members_user_id_fkey',
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete('cascade'),
    check(
      'organization_members_member_role_check',
      sql`${table.memberRole} IN (${sqlValueList(ORGANIZATION_MEMBER_ROLES)})`,
    ),
    // A user acts on behalf of a single organization, so `/organizations/me` is unambiguous
    uniqueIndex('uq_organization_members_user').on(table.userId),
  ],
).enableRLS();

/** Non-sensitive fields of approved organizations (managed by migration 0003, FR-12). */
export const publicOrganizations = pgView('public_organizations', {
  id: uuid('id'),
  name: text('name'),
  orgRole: userRoleEnum('org_role'),
  orgType: text('org_type', { enum: ORGANIZATION_TYPES }),
  verifiedBadge: boolean('verified_badge'),
  verificationStatus: verificationStatusEnum('verification_status'),
  areaId: uuid('area_id'),
}).existing();

export type Organization = typeof organizations.$inferSelect;
export type NewOrganization = typeof organizations.$inferInsert;
export type OrganizationDocument = typeof organizationDocuments.$inferSelect;
export type NewOrganizationDocument = typeof organizationDocuments.$inferInsert;
export type OrganizationMember = typeof organizationMembers.$inferSelect;
export type NewOrganizationMember = typeof organizationMembers.$inferInsert;

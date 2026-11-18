import { sql } from 'drizzle-orm';
import {
  check,
  foreignKey,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { sqlValueList } from './sql.utils';
import { users } from './users.schema';

// Immutable admin audit trail from migration 0003 (FR-56, NFR-20); rows cannot be updated
// and cannot be deleted before they are 1 year old (enforced by a trigger).

export const AUDIT_TARGET_TYPES = [
  'user',
  'organization',
  'listing',
  'claim',
  'report',
  'reference_data',
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    actorId: uuid('actor_id').notNull(),
    action: text('action').notNull(),
    targetType: text('target_type', { enum: AUDIT_TARGET_TYPES }).notNull(),
    targetId: uuid('target_id').notNull(),
    reason: text('reason'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    foreignKey({
      name: 'audit_logs_actor_id_fkey',
      columns: [table.actorId],
      foreignColumns: [users.id],
    }).onDelete('restrict'),
    check(
      'audit_logs_target_type_check',
      sql`${table.targetType} IN (${sqlValueList(AUDIT_TARGET_TYPES)})`,
    ),
    index('idx_audit_logs_created_at').on(table.createdAt.desc().nullsFirst()),
    index('idx_audit_logs_actor_action').on(table.actorId, table.action),
    index('idx_audit_logs_target').on(table.targetType, table.targetId),
  ],
).enableRLS();

export type AuditLog = typeof auditLogs.$inferSelect;
export type NewAuditLog = typeof auditLogs.$inferInsert;

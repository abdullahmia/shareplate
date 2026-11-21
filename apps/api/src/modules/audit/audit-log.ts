import type { AuditTargetType } from '@shareplate/common';

/** Anything that can run a query: a pooled client inside a transaction, or the pool itself. */
export interface QueryExecutor {
  query: (text: string, params?: unknown[]) => Promise<unknown>;
}

export interface AuditLogEntry {
  actorId: string;
  action: string;
  targetType: AuditTargetType;
  targetId: string;
  reason?: string | null;
  /** Before/after snapshot and side effects, shown in the audit log explorer. */
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Appends an audit entry (FR-56, NFR-20). Call it with the transaction's client so the
 * entry commits or rolls back with the action it records. Rows can never be changed
 * afterwards: a database trigger rejects updates, and deletes within the 1-year retention.
 */
export async function recordAuditLog(executor: QueryExecutor, entry: AuditLogEntry) {
  await executor.query(
    `INSERT INTO public.audit_logs (
       actor_id, action, target_type, target_id, reason, metadata, ip_address
     )
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
    [
      entry.actorId,
      entry.action,
      entry.targetType,
      entry.targetId,
      entry.reason ?? null,
      JSON.stringify(entry.metadata ?? {}),
      entry.ipAddress ?? null,
    ],
  );
}

/**
 * The fields that differ between two snapshots, as `{ before, after }` holding only those
 * fields, for an audit entry's diff view.
 */
export function diffSnapshots(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
): { before: Record<string, unknown>; after: Record<string, unknown> } {
  const changedBefore: Record<string, unknown> = {};
  const changedAfter: Record<string, unknown> = {};
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(normalize(before[key])) !== JSON.stringify(normalize(after[key]))) {
      changedBefore[key] = normalize(before[key]) ?? null;
      changedAfter[key] = normalize(after[key]) ?? null;
    }
  }
  return { before: changedBefore, after: changedAfter };
}

/** Dates as ISO strings and numeric strings as numbers, so equal values compare equal. */
function normalize(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && /^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

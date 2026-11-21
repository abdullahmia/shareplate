import { Injectable } from '@nestjs/common';
import { type AuditTargetType, IMPACT_TIMEZONE } from '@shareplate/common';
import type { AuditLogQuery } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';
import { type AuditLogEntry, type QueryExecutor, recordAuditLog } from './audit-log';

interface AuditLogRow {
  id: string;
  actor_id: string;
  actor_name: string;
  actor_email: string | null;
  action: string;
  target_type: AuditTargetType;
  target_id: string;
  target_label: string | null;
  reason: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string | Date;
  total_count: number;
}

/**
 * The administrator audit trail (FR-56, NFR-20): every admin action and verification decision
 * is appended in the same transaction as the action, and is searchable here.
 */
@Injectable()
export class AuditLogService {
  constructor(private readonly databaseService: DatabaseService) {}

  /** Appends an entry; pass the transaction's client so it commits with the action. */
  record(executor: QueryExecutor, entry: AuditLogEntry) {
    return recordAuditLog(executor, entry);
  }

  /** Newest first, filtered by actor, action, target and an inclusive Dhaka date range. */
  async list(query: AuditLogQuery) {
    const result = await this.databaseService.query<AuditLogRow>(
      `SELECT a.id, a.actor_id, actor.name AS actor_name, actor.email AS actor_email,
         a.action, a.target_type, a.target_id, a.reason, a.metadata, a.ip_address, a.created_at,
         -- Live name first; the name recorded with the entry keeps it readable after deletion
         COALESCE(CASE a.target_type
           WHEN 'user' THEN tu.name
           WHEN 'organization' THEN tor.name
           WHEN 'listing' THEN tl.title
           WHEN 'claim' THEN tcl.title
           WHEN 'report' THEN replace(tr.category::text, '_', ' ')
         END, a.metadata->>'label') AS target_label,
         COUNT(*) OVER()::int AS total_count
       FROM public.audit_logs a
       JOIN public.users actor ON actor.id = a.actor_id
       LEFT JOIN public.users tu ON a.target_type = 'user' AND tu.id = a.target_id
       LEFT JOIN public.organizations tor ON a.target_type = 'organization' AND tor.id = a.target_id
       LEFT JOIN public.listings tl ON a.target_type = 'listing' AND tl.id = a.target_id
       LEFT JOIN public.claims tc ON a.target_type = 'claim' AND tc.id = a.target_id
       LEFT JOIN public.listings tcl ON tcl.id = tc.listing_id
       LEFT JOIN public.reports tr ON a.target_type = 'report' AND tr.id = a.target_id
       WHERE ($1::uuid IS NULL OR a.actor_id = $1)
         AND ($2::text IS NULL OR a.action = $2)
         AND ($3::text IS NULL OR a.target_type = $3)
         AND ($4::uuid IS NULL OR a.target_id = $4)
         AND ($5::date IS NULL OR a.created_at >= ($5::date::timestamp AT TIME ZONE $7))
         AND ($6::date IS NULL OR a.created_at < (($6::date + 1)::timestamp AT TIME ZONE $7))
       ORDER BY a.created_at DESC, a.id DESC
       LIMIT $8 OFFSET $9`,
      [
        query.actorId ?? null,
        query.action ?? null,
        query.targetType ?? null,
        query.targetId ?? null,
        query.from ?? null,
        query.to ?? null,
        IMPACT_TIMEZONE,
        query.limit,
        (query.page - 1) * query.limit,
      ],
    );

    const totalItems = result.rows[0]?.total_count ?? 0;
    return {
      items: result.rows.map((row) => ({
        id: row.id,
        actor: { id: row.actor_id, name: row.actor_name, email: row.actor_email },
        action: row.action,
        targetType: row.target_type,
        targetId: row.target_id,
        targetLabel: row.target_label,
        reason: row.reason,
        metadata: row.metadata ?? {},
        ipAddress: row.ip_address,
        createdAt: new Date(row.created_at).toISOString(),
      })),
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }
}

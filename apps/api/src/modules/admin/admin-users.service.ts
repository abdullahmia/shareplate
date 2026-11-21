import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type AuthenticatedUser,
  ERROR_CODES,
  type UserRole,
  type UserStatus,
  type VerificationStatus,
} from '@shareplate/common';
import type {
  AdminModerateUserInput,
  AdminSuspendUserInput,
  AdminUsersQuery,
} from '@shareplate/validations';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { AuditLogService } from '../audit/audit-log.service';
import { insertNotifications, type InAppNotification } from '../listings/listing-notifications';
import { restrictUser, setAuthBan } from '../moderation/user-moderation';

type Timestamp = string | Date;

interface UserListRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  donor_type: string | null;
  status: UserStatus;
  anonymized_at: Timestamp | null;
  created_at: Timestamp;
  org_id: string | null;
  org_name: string | null;
  org_status: VerificationStatus | null;
  open_reports: number;
  total_count: number;
}

const RESTRICTED_STATUSES: readonly UserStatus[] = ['suspended', 'banned'];

/** Escapes LIKE wildcards so a search for "50%" matches the literal text. */
const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const iso = (value: Timestamp | null) => (value ? new Date(value).toISOString() : null);

/**
 * The administrator user console (FR-53): search and inspect accounts, and suspend, ban or
 * reactivate them with a recorded reason (FR-56).
 */
@Injectable()
export class AdminUsersService {
  private readonly logger = new Logger(AdminUsersService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly auditLogService: AuditLogService,
  ) {}

  /** Newest accounts first, searched by name, email or phone and filtered by role and status. */
  async listUsers(query: AdminUsersQuery) {
    const result = await this.databaseService.query<UserListRow>(
      `SELECT u.id, u.name, u.email, u.phone, u.role, u.donor_type, u.status, u.anonymized_at,
         u.created_at, o.id AS org_id, o.name AS org_name, o.verification_status AS org_status,
         (SELECT COUNT(*)::int FROM public.reports r
           WHERE r.target_user_id = u.id AND r.status IN ('open', 'under_review')) AS open_reports,
         COUNT(*) OVER()::int AS total_count
       FROM public.users u
       LEFT JOIN LATERAL (
         SELECT id, name, verification_status FROM public.organizations
         WHERE owner_user_id = u.id
         ORDER BY created_at DESC
         LIMIT 1
       ) o ON TRUE
       WHERE ($1::text IS NULL OR u.name ILIKE $1 OR u.email ILIKE $1 OR u.phone ILIKE $1
           OR o.name ILIKE $1)
         AND ($2::public.user_role IS NULL OR u.role = $2)
         AND ($3::public.user_status IS NULL OR u.status = $3)
       ORDER BY u.created_at DESC, u.id
       LIMIT $4 OFFSET $5`,
      [
        query.q ? likePattern(query.q) : null,
        query.role ?? null,
        query.status ?? null,
        query.limit,
        (query.page - 1) * query.limit,
      ],
    );

    const totalItems = result.rows[0]?.total_count ?? 0;
    return {
      items: result.rows.map((row) => this.mapListRow(row)),
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }

  /**
   * One account in full (FR-53): profile, organization, listing and claim counts, rating,
   * the reports filed by and against them, and the admin actions taken on them.
   */
  async getUser(userId: string) {
    const [profile, reports, audit] = await Promise.all([
      this.databaseService.query<
        UserListRow & {
          language: string;
          locked_until: Timestamp | null;
          deletion_requested_at: Timestamp | null;
          org_role: string | null;
          org_type: string | null;
          org_registration: string | null;
          area_name: string | null;
          listings_total: number;
          listings_active: number;
          claims_total: number;
          claims_open: number;
          completed_handovers: number;
          average_rating: number | null;
          rating_count: number;
          reports_filed: number;
          reports_against: number;
        }
      >(
        `SELECT u.id, u.name, u.email, u.phone, u.role, u.donor_type, u.status, u.language,
           u.anonymized_at, u.created_at, u.locked_until, u.deletion_requested_at,
           o.id AS org_id, o.name AS org_name, o.verification_status AS org_status,
           o.org_role, o.org_type, o.registration_number AS org_registration,
           a.name_en AS area_name, 0 AS open_reports, 0 AS total_count,
           (SELECT COUNT(*)::int FROM public.listings WHERE donor_id = u.id) AS listings_total,
           (SELECT COUNT(*)::int FROM public.listings
             WHERE donor_id = u.id AND status IN ('listed', 'paused', 'fully_claimed')) AS listings_active,
           (SELECT COUNT(*)::int FROM public.claims WHERE recipient_id = u.id) AS claims_total,
           (SELECT COUNT(*)::int FROM public.claims
             WHERE recipient_id = u.id AND status IN ('claimed', 'accepted')) AS claims_open,
           (SELECT COUNT(*)::int FROM public.handover_ledger
             WHERE donor_id = u.id OR recipient_id = u.id) AS completed_handovers,
           (SELECT AVG(score)::float8 FROM public.ratings WHERE rated_user_id = u.id) AS average_rating,
           (SELECT COUNT(*)::int FROM public.ratings WHERE rated_user_id = u.id) AS rating_count,
           (SELECT COUNT(*)::int FROM public.reports WHERE reporter_id = u.id) AS reports_filed,
           (SELECT COUNT(*)::int FROM public.reports WHERE target_user_id = u.id) AS reports_against
         FROM public.users u
         LEFT JOIN LATERAL (
           SELECT id, name, verification_status, org_role, org_type, registration_number, area_id
           FROM public.organizations
           WHERE owner_user_id = u.id
           ORDER BY created_at DESC
           LIMIT 1
         ) o ON TRUE
         LEFT JOIN public.areas a ON a.id = o.area_id
         WHERE u.id = $1`,
        [userId],
      ),
      this.databaseService.query<{
        id: string;
        category: string;
        status: string;
        created_at: Timestamp;
        reporter_name: string;
      }>(
        `SELECT r.id, r.category, r.status, r.created_at, ru.name AS reporter_name
         FROM public.reports r
         JOIN public.users ru ON ru.id = r.reporter_id
         WHERE r.target_user_id = $1
         ORDER BY r.created_at DESC
         LIMIT 5`,
        [userId],
      ),
      this.databaseService.query<{
        id: string;
        action: string;
        reason: string | null;
        created_at: Timestamp;
        actor_name: string;
      }>(
        `SELECT a.id, a.action, a.reason, a.created_at, actor.name AS actor_name
         FROM public.audit_logs a
         JOIN public.users actor ON actor.id = a.actor_id
         WHERE a.target_type = 'user' AND a.target_id = $1
         ORDER BY a.created_at DESC
         LIMIT 10`,
        [userId],
      ),
    ]);

    const row = profile.rows[0];
    if (!row) throw this.notFound();

    return {
      ...this.mapListRow(row),
      language: row.language,
      lockedUntil: iso(row.locked_until),
      deletionRequestedAt: iso(row.deletion_requested_at),
      organization: row.org_id
        ? {
            id: row.org_id,
            name: row.org_name,
            role: row.org_role,
            type: row.org_type,
            registrationNumber: row.org_registration,
            verificationStatus: row.org_status,
            areaName: row.area_name,
          }
        : null,
      stats: {
        listingsTotal: row.listings_total,
        listingsActive: row.listings_active,
        claimsTotal: row.claims_total,
        claimsOpen: row.claims_open,
        completedHandovers: row.completed_handovers,
        averageRating: row.average_rating === null ? null : Math.round(row.average_rating * 10) / 10,
        ratingCount: row.rating_count,
        reportsFiled: row.reports_filed,
        reportsAgainst: row.reports_against,
      },
      recentReports: reports.rows.map((report) => ({
        id: report.id,
        category: report.category,
        status: report.status,
        reporterName: report.reporter_name,
        createdAt: iso(report.created_at),
      })),
      recentActions: audit.rows.map((entry) => ({
        id: entry.id,
        action: entry.action,
        reason: entry.reason,
        actorName: entry.actor_name,
        createdAt: iso(entry.created_at),
      })),
    };
  }

  /**
   * Suspends or bans an account (FR-53): it can no longer call the API, its open listings and
   * claims are cancelled with the other parties told, and its sessions are revoked. The user
   * is notified and the action is audited with the reason (FR-56).
   */
  async suspendUser(
    admin: AuthenticatedUser,
    userId: string,
    input: AdminSuspendUserInput,
    ipAddress: string | null,
  ) {
    await this.databaseService.withTransaction(async (client) => {
      const user = await this.lockUser(client, userId);
      if (user.id === admin.id || user.role === 'admin') {
        throw new BadRequestException({
          errorCode: ERROR_CODES.VALIDATION_ERROR,
          message: 'Administrator accounts cannot be suspended here',
        });
      }
      if (user.anonymized_at || user.status === 'deactivated') {
        throw this.conflict('This account has been deactivated and cannot be suspended');
      }
      if (user.status === input.status) {
        throw this.conflict(`This account is already ${input.status}`);
      }
      if (user.status === 'banned') {
        throw this.conflict('This account is banned; reactivate it before changing the sanction');
      }

      const notifications: InAppNotification[] = [];
      const effects = await restrictUser(client, userId, input.status, notifications);
      const verb = input.status === 'banned' ? 'banned' : 'suspended';
      notifications.push({
        userId,
        eventType: 'moderation_warning',
        titleEn: `Your account was ${verb}`,
        titleBn: input.status === 'banned' ? 'আপনার অ্যাকাউন্ট নিষিদ্ধ করা হয়েছে' : 'আপনার অ্যাকাউন্ট স্থগিত করা হয়েছে',
        bodyEn: `Shareplate administrators ${verb} your account. Reason: ${input.reason} Contact support to appeal.`,
        bodyBn: `শেয়ারপ্লেট প্রশাসক আপনার অ্যাকাউন্ট ${input.status === 'banned' ? 'নিষিদ্ধ' : 'স্থগিত'} করেছেন। কারণ: ${input.reason} আপিল করতে সহায়তায় যোগাযোগ করুন।`,
        referenceType: null,
        referenceId: null,
      });
      await insertNotifications(client, notifications);

      await this.auditLogService.record(client, {
        actorId: admin.id,
        action: input.status === 'banned' ? 'user.ban' : 'user.suspend',
        targetType: 'user',
        targetId: userId,
        reason: input.reason,
        ipAddress,
        metadata: {
          label: user.name,
          before: { status: user.status },
          after: { status: input.status },
          ...effects,
        },
      });
    });

    await setAuthBan(this.databaseService, userId, true, this.logger);
    return this.getUser(userId);
  }

  /** Restores a suspended or banned account to active (FR-53), audited with the reason. */
  async reactivateUser(
    admin: AuthenticatedUser,
    userId: string,
    input: AdminModerateUserInput,
    ipAddress: string | null,
  ) {
    await this.databaseService.withTransaction(async (client) => {
      const user = await this.lockUser(client, userId);
      if (!RESTRICTED_STATUSES.includes(user.status)) {
        throw this.conflict('Only a suspended or banned account can be reactivated');
      }

      await client.query(
        `UPDATE public.users
         SET status = 'active', failed_login_attempts = 0, locked_until = NULL, updated_at = NOW()
         WHERE id = $1`,
        [userId],
      );
      await insertNotifications(client, [
        {
          userId,
          eventType: 'moderation_warning',
          titleEn: 'Your account is active again',
          titleBn: 'আপনার অ্যাকাউন্ট আবার সক্রিয়',
          bodyEn: `Shareplate administrators reactivated your account. Reason: ${input.reason}`,
          bodyBn: `শেয়ারপ্লেট প্রশাসক আপনার অ্যাকাউন্ট আবার সক্রিয় করেছেন। কারণ: ${input.reason}`,
          referenceType: null,
          referenceId: null,
        },
      ]);
      await this.auditLogService.record(client, {
        actorId: admin.id,
        action: 'user.reactivate',
        targetType: 'user',
        targetId: userId,
        reason: input.reason,
        ipAddress,
        metadata: { label: user.name, before: { status: user.status }, after: { status: 'active' } },
      });
    });

    await setAuthBan(this.databaseService, userId, false, this.logger);
    return this.getUser(userId);
  }

  private async lockUser(client: PoolClient, userId: string) {
    const result = await client.query<{
      id: string;
      name: string;
      role: UserRole;
      status: UserStatus;
      anonymized_at: Timestamp | null;
    }>(`SELECT id, name, role, status, anonymized_at FROM public.users WHERE id = $1 FOR UPDATE`, [
      userId,
    ]);
    const user = result.rows[0];
    if (!user) throw this.notFound();
    return user;
  }

  private mapListRow(row: UserListRow) {
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      phone: row.phone,
      role: row.role,
      donorType: row.donor_type,
      status: row.status,
      anonymized: row.anonymized_at !== null,
      createdAt: iso(row.created_at),
      organizationName: row.org_name,
      organizationStatus: row.org_status,
      openReports: row.open_reports,
    };
  }

  private conflict(message: string) {
    return new ConflictException({ errorCode: ERROR_CODES.CONFLICT, message });
  }

  private notFound() {
    return new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'User not found' });
  }
}

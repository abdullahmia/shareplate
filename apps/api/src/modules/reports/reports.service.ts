import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  type AuthenticatedUser,
  ERROR_CODES,
  MAX_REPORT_EVIDENCE_PHOTOS,
  MAX_REPORTS_PER_HOUR,
  REPORT_EVIDENCE_SIGNED_URL_TTL_SECONDS,
  type ReportCategory,
  type ReportStatus,
  type ReportTargetType,
  type ResolutionAction,
  STORAGE_BUCKETS,
  type UserRole,
  type UserStatus,
} from '@shareplate/common';
import type {
  CreateReportInput,
  ListReportsQuery,
  ResolveReportInput,
} from '@shareplate/validations';
import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { type ImageUpload, prepareImageUpload } from '../../common/utils/image-upload.util';
import { DatabaseService } from '../../database/database.service';
import { insertNotifications, type InAppNotification } from '../listings/listing-notifications';

type Timestamp = string | Date;

interface ReportRow {
  id: string;
  reporter_id: string;
  target_type: ReportTargetType;
  target_user_id: string | null;
  target_listing_id: string | null;
  target_claim_id: string | null;
  category: ReportCategory;
  description: string;
  evidence_photos: string[];
  status: ReportStatus;
  resolution_action: ResolutionAction | null;
  outcome_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  reporter_name: string;
  reporter_email: string | null;
  reporter_role: UserRole;
  target_user_name: string | null;
  target_user_role: UserRole | null;
  target_user_status: UserStatus | null;
  target_listing_title: string | null;
  target_listing_status: string | null;
  target_claim_status: string | null;
  reviewer_name: string | null;
  total_count?: number;
}

const REPORT_COLUMNS = `
  r.id, r.reporter_id, r.target_type, r.target_user_id, r.target_listing_id, r.target_claim_id,
  r.category, r.description, r.evidence_photos, r.status, r.resolution_action, r.outcome_notes,
  r.reviewed_by, r.reviewed_at, r.created_at, r.updated_at,
  ru.name AS reporter_name, ru.email AS reporter_email, ru.role AS reporter_role,
  tu.name AS target_user_name, tu.role AS target_user_role, tu.status AS target_user_status,
  tl.title AS target_listing_title, tl.status AS target_listing_status,
  tc.status AS target_claim_status, rv.name AS reviewer_name`;

const REPORT_FROM = `
  FROM public.reports r
  JOIN public.users ru ON ru.id = r.reporter_id
  LEFT JOIN public.users tu ON tu.id = r.target_user_id
  LEFT JOIN public.listings tl ON tl.id = r.target_listing_id
  LEFT JOIN public.claims tc ON tc.id = r.target_claim_id
  LEFT JOIN public.users rv ON rv.id = r.reviewed_by`;

/** Open reports first, food safety first among them, then oldest first (FR-46). */
const QUEUE_ORDER = `
  CASE r.status WHEN 'open' THEN 0 WHEN 'under_review' THEN 1 ELSE 2 END,
  CASE WHEN r.status IN ('open', 'under_review') AND r.category = 'food_safety_or_quality'
    THEN 0 ELSE 1 END,
  CASE WHEN r.status IN ('open', 'under_review') THEN r.created_at END ASC,
  r.updated_at DESC`;

const CATEGORY_LABELS: Record<ReportCategory, { en: string; bn: string }> = {
  food_safety_or_quality: { en: 'a food quality or safety problem', bn: 'খাবারের মান বা নিরাপত্তা সমস্যা' },
  no_show: { en: 'a missed pickup', bn: 'পিকআপে না আসা' },
  misconduct: { en: 'misconduct', bn: 'অসদাচরণ' },
  inappropriate_listing: { en: 'an inappropriate listing', bn: 'অনুপযুক্ত তালিকা' },
  fake_organization: { en: 'a fake organization', bn: 'ভুয়া প্রতিষ্ঠান' },
  other: { en: 'a problem', bn: 'একটি সমস্যা' },
};

/** Listing statuses a moderation action can still stop. */
const ACTIVE_LISTING_STATUSES = ['listed', 'paused', 'fully_claimed'];

/** Indefinite Supabase Auth ban, so a suspended or banned user's refresh tokens stop working. */
const AUTH_BAN_DURATION = '876000h';

interface ResolvedTarget {
  userId: string | null;
  listingId: string | null;
  claimId: string | null;
}

/**
 * Issue reports and moderation (FR-44, FR-45, FR-46): users report food safety problems with
 * photos, no-shows, misconduct and inappropriate listings; administrators review them and can
 * warn, remove a listing, suspend or ban, with every outcome in the audit log (FR-56).
 */
@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Stores evidence photos in the private `report-evidence` bucket under the reporter's
   * folder (FR-44, NFR-10) and returns their paths with short-lived previews.
   */
  async uploadEvidence(user: AuthenticatedUser, uploads: ImageUpload[]) {
    if (uploads.length > MAX_REPORT_EVIDENCE_PHOTOS) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: `Upload at most ${MAX_REPORT_EVIDENCE_PHOTOS} photos`,
      });
    }
    // Validate every file before storing any, so a bad file leaves no partial upload
    const prepared = uploads.map((upload) => prepareImageUpload(upload));
    const storage = this.storage();
    const paths: string[] = [];

    for (const image of prepared) {
      const path = `${user.id}/${randomUUID()}.${image.extension}`;
      const { error } = await storage.upload(path, image.buffer, {
        contentType: image.mimeType,
        upsert: false,
      });
      if (error) {
        this.logger.error(`Report evidence upload failed: ${error.message}`);
        if (paths.length > 0) await storage.remove(paths);
        throw new InternalServerErrorException({
          errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
          message: 'Failed to store the photos, please try again',
        });
      }
      paths.push(path);
    }

    const signed = await this.signEvidence(paths);
    return { photos: paths.map((path) => ({ path, previewUrl: signed.get(path) ?? null })) };
  }

  /** Files a report after checking its target, the reporter's relation to it and evidence. */
  async createReport(user: AuthenticatedUser, input: CreateReportInput) {
    const foreign = input.evidencePhotos.filter((path) => !path.startsWith(`${user.id}/`));
    if (foreign.length > 0) {
      throw this.validation('evidencePhotos', 'Photos must be uploaded by you through Shareplate');
    }

    // Per reporter, not per IP: an NGO office often shares one address (FR-45)
    const recent = await this.databaseService.query<{ total: number }>(
      `SELECT COUNT(*)::int AS total FROM public.reports
       WHERE reporter_id = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
      [user.id],
    );
    if ((recent.rows[0]?.total ?? 0) >= MAX_REPORTS_PER_HOUR) {
      throw new HttpException(
        {
          errorCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
          message: `You can send up to ${MAX_REPORTS_PER_HOUR} reports an hour. Please try again later.`,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const target = await this.resolveTarget(user, input);
    const duplicate = await this.databaseService.query(
      `SELECT 1 FROM public.reports
       WHERE reporter_id = $1 AND target_type = $2 AND category = $3
         AND status IN ('open', 'under_review')
         AND COALESCE(target_claim_id, target_listing_id, target_user_id) = $4
       LIMIT 1`,
      [user.id, input.targetType, input.category, input.targetId],
    );
    if (duplicate.rows.length > 0) {
      throw new ConflictException({
        errorCode: ERROR_CODES.CONFLICT,
        message: 'You already reported this, and it is still being reviewed',
      });
    }

    const inserted = await this.databaseService.query<{ id: string }>(
      `INSERT INTO public.reports (
         reporter_id, target_type, target_user_id, target_listing_id, target_claim_id,
         category, description, evidence_photos
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id`,
      [
        user.id,
        input.targetType,
        target.userId,
        target.listingId,
        target.claimId,
        input.category,
        input.description,
        input.evidencePhotos,
      ],
    );
    const row = await this.findReport(inserted.rows[0]!.id);
    return this.mapForReporter(row!);
  }

  /** The reporter's own reports and whether they were acted on, never the admin's notes. */
  async listMyReports(user: AuthenticatedUser, query: ListReportsQuery) {
    const result = await this.databaseService.query<ReportRow>(
      `SELECT ${REPORT_COLUMNS}, COUNT(*) OVER()::int AS total_count
       ${REPORT_FROM}
       WHERE r.reporter_id = $1 AND ($2::text IS NULL OR r.status = $2)
       ORDER BY r.created_at DESC
       LIMIT $3 OFFSET $4`,
      [user.id, query.status ?? null, query.limit, (query.page - 1) * query.limit],
    );
    return this.page(result.rows, query, (row) => this.mapForReporter(row));
  }

  /** The moderation queue (FR-46), filterable by status and category. */
  async listReports(query: ListReportsQuery) {
    const result = await this.databaseService.query<ReportRow>(
      `SELECT ${REPORT_COLUMNS}, COUNT(*) OVER()::int AS total_count
       ${REPORT_FROM}
       WHERE ($1::text IS NULL OR r.status = $1) AND ($2::text IS NULL OR r.category = $2)
       ORDER BY ${QUEUE_ORDER}
       LIMIT $3 OFFSET $4`,
      [query.status ?? null, query.category ?? null, query.limit, (query.page - 1) * query.limit],
    );
    return this.page(result.rows, query, (row) => this.mapForAdmin(row));
  }

  /** One report with signed evidence links and context about its target (FR-46). */
  async getReport(reportId: string) {
    const row = await this.findReport(reportId);
    if (!row) throw this.notFound();

    const [signed, prior, target] = await Promise.all([
      this.signEvidence(row.evidence_photos),
      row.target_user_id
        ? this.databaseService.query<{ total: number }>(
            `SELECT COUNT(*)::int AS total FROM public.reports
             WHERE target_user_id = $1 AND id <> $2`,
            [row.target_user_id, reportId],
          )
        : Promise.resolve(null),
      row.target_user_id
        ? this.databaseService.query<{ email: string | null; phone: string | null }>(
            `SELECT email, phone FROM public.users WHERE id = $1`,
            [row.target_user_id],
          )
        : Promise.resolve(null),
    ]);

    return {
      ...this.mapForAdmin(row),
      outcomeNotes: row.outcome_notes,
      evidence: row.evidence_photos.map((path) => ({ path, url: signed.get(path) ?? null })),
      targetUser: row.target_user_id
        ? {
            id: row.target_user_id,
            name: row.target_user_name,
            role: row.target_user_role,
            status: row.target_user_status,
            email: target?.rows[0]?.email ?? null,
            phone: target?.rows[0]?.phone ?? null,
            priorReports: prior?.rows[0]?.total ?? 0,
          }
        : null,
    };
  }

  /** Marks an open report as being reviewed by this admin. */
  async startReview(admin: AuthenticatedUser, reportId: string) {
    const result = await this.databaseService.query(
      `UPDATE public.reports
       SET status = 'under_review', reviewed_by = $2, updated_at = NOW()
       WHERE id = $1 AND status = 'open'`,
      [reportId, admin.id],
    );
    if (result.rowCount === 0) {
      const row = await this.findReport(reportId);
      if (!row) throw this.notFound();
      if (row.status !== 'under_review') throw this.alreadyClosed(row.status);
    }
    return this.getReport(reportId);
  }

  /**
   * Resolves or dismisses a report in one transaction (FR-46): applies the moderation action,
   * records the outcome and audit entries (FR-56) and notifies the reporter and the affected
   * user (FR-37). A suspension or ban also stops the user's open listings and claims, and
   * their Supabase sessions are revoked after commit.
   */
  async resolveReport(
    admin: AuthenticatedUser,
    reportId: string,
    input: ResolveReportInput,
    ipAddress: string | null,
  ) {
    const action = input.resolutionAction;

    const sanctionedUserId = await this.databaseService.withTransaction(async (client) => {
      const locked = await client.query<ReportRow>(
        `SELECT ${REPORT_COLUMNS} ${REPORT_FROM} WHERE r.id = $1 FOR UPDATE OF r`,
        [reportId],
      );
      const report = locked.rows[0];
      if (!report) throw this.notFound();
      if (report.status === 'resolved' || report.status === 'dismissed') {
        throw this.alreadyClosed(report.status);
      }

      const category = CATEGORY_LABELS[report.category];
      const notifications: InAppNotification[] = [];
      const audit: { action: string; targetType: string; targetId: string; metadata: object }[] = [];
      let sanctioned: string | null = null;
      let effects: Record<string, unknown> = {};

      if (action === 'listing_removed') {
        if (!report.target_listing_id) {
          throw this.validation('resolutionAction', 'This report has no listing to remove');
        }
        effects = await this.removeListing(client, report.target_listing_id, notifications);
        audit.push({
          action: 'listing.remove',
          targetType: 'listing',
          targetId: report.target_listing_id,
          metadata: { reportId, ...effects },
        });
      }

      if (action === 'warning' || action === 'user_suspended' || action === 'user_banned') {
        if (!report.target_user_id) {
          throw this.validation('resolutionAction', 'This report has no user to act on');
        }
        if (report.target_user_id === admin.id || report.target_user_role === 'admin') {
          throw this.validation('resolutionAction', 'Administrators cannot be sanctioned here');
        }
      }

      if ((action === 'user_suspended' || action === 'user_banned') && report.target_user_id) {
        const status = action === 'user_suspended' ? 'suspended' : 'banned';
        effects = await this.restrictUser(client, report.target_user_id, status, notifications);
        sanctioned = report.target_user_id;
        audit.push({
          action: action === 'user_suspended' ? 'user.suspend' : 'user.ban',
          targetType: 'user',
          targetId: report.target_user_id,
          metadata: {
            reportId,
            before: { status: report.target_user_status },
            after: { status },
            ...effects,
          },
        });
      }

      if (action !== 'none' && report.target_user_id) {
        const notice = {
          warning: {
            en: `You received an official warning after a report about ${category.en}. Repeated problems can lead to suspension.`,
            bn: `${category.bn} নিয়ে একটি অভিযোগের পর আপনাকে আনুষ্ঠানিক সতর্কবার্তা দেওয়া হয়েছে। বারবার সমস্যা হলে অ্যাকাউন্ট স্থগিত হতে পারে।`,
          },
          listing_removed: {
            en: `One of your listings was removed after a report about ${category.en}.`,
            bn: `${category.bn} নিয়ে একটি অভিযোগের পর আপনার একটি তালিকা সরানো হয়েছে।`,
          },
          user_suspended: {
            en: `Your account was suspended after a report about ${category.en}. Contact support to appeal.`,
            bn: `${category.bn} নিয়ে একটি অভিযোগের পর আপনার অ্যাকাউন্ট স্থগিত করা হয়েছে। আপিল করতে সহায়তায় যোগাযোগ করুন।`,
          },
          user_banned: {
            en: `Your account was banned after a report about ${category.en}. Contact support to appeal.`,
            bn: `${category.bn} নিয়ে একটি অভিযোগের পর আপনার অ্যাকাউন্ট নিষিদ্ধ করা হয়েছে। আপিল করতে সহায়তায় যোগাযোগ করুন।`,
          },
        }[action];
        notifications.push({
          userId: report.target_user_id,
          eventType: 'moderation_warning',
          titleEn: 'Notice from Shareplate moderation',
          titleBn: 'শেয়ারপ্লেট মডারেশনের নোটিশ',
          bodyEn: notice.en,
          bodyBn: notice.bn,
          referenceType: report.target_listing_id && action === 'listing_removed' ? 'listing' : 'report',
          referenceId:
            report.target_listing_id && action === 'listing_removed' ? report.target_listing_id : reportId,
        });
      }

      await client.query(
        `UPDATE public.reports
         SET status = $2, resolution_action = $3, outcome_notes = $4, reviewed_by = $5,
             reviewed_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [reportId, input.status, action, input.outcomeNotes, admin.id],
      );

      const actionTaken = input.status === 'resolved' && action !== 'none';
      notifications.push({
        userId: report.reporter_id,
        eventType: 'report_resolved',
        titleEn: 'Your report was reviewed',
        titleBn: 'আপনার অভিযোগ পর্যালোচনা করা হয়েছে',
        bodyEn: actionTaken
          ? `Thank you. We reviewed your report about ${category.en} and took action.`
          : `We reviewed your report about ${category.en}. No further action was needed.`,
        bodyBn: actionTaken
          ? `ধন্যবাদ। ${category.bn} নিয়ে আপনার অভিযোগ পর্যালোচনা করে ব্যবস্থা নেওয়া হয়েছে।`
          : `${category.bn} নিয়ে আপনার অভিযোগ পর্যালোচনা করা হয়েছে। আর কোনো ব্যবস্থার প্রয়োজন হয়নি।`,
        referenceType: 'report',
        referenceId: reportId,
      });
      await insertNotifications(client, notifications);

      audit.unshift({
        action: input.status === 'resolved' ? 'report.resolve' : 'report.dismiss',
        targetType: 'report',
        targetId: reportId,
        metadata: {
          category: report.category,
          resolutionAction: action,
          targetUserId: report.target_user_id,
          targetListingId: report.target_listing_id,
          ...effects,
        },
      });
      for (const entry of audit) {
        await client.query(
          `INSERT INTO public.audit_logs (
             actor_id, action, target_type, target_id, reason, metadata, ip_address
           )
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)`,
          [
            admin.id,
            entry.action,
            entry.targetType,
            entry.targetId,
            input.outcomeNotes,
            JSON.stringify(entry.metadata),
            ipAddress,
          ],
        );
      }
      return sanctioned;
    });

    if (sanctionedUserId) await this.revokeSessions(sanctionedUserId);
    return this.getReport(reportId);
  }

  /** Cancels an active listing and its open claims, telling the claimants why. */
  private async removeListing(
    client: PoolClient,
    listingId: string,
    notifications: InAppNotification[],
  ) {
    const listing = await client.query<{ title: string; status: string }>(
      `UPDATE public.listings SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1 AND status = ANY($2::public.listing_status[])
       RETURNING title, status`,
      [listingId, ACTIVE_LISTING_STATUSES],
    );
    if (listing.rows.length === 0) return { listingCancelled: false, cancelledClaims: 0 };

    const claims = await this.cancelClaims(
      client,
      `listing_id = $1`,
      [listingId],
      'listing_removed',
    );
    const title = listing.rows[0]!.title;
    notifications.push(
      ...claims.map<InAppNotification>((claim) => ({
        userId: claim.recipient_id,
        eventType: 'claim_cancelled',
        titleEn: 'Listing removed',
        titleBn: 'তালিকা সরানো হয়েছে',
        bodyEn: `"${title}" was removed by Shareplate moderation, so your claim was cancelled.`,
        bodyBn: `শেয়ারপ্লেট মডারেশন "${title}" সরিয়েছে, তাই আপনার দাবি বাতিল হয়েছে।`,
        referenceType: 'claim',
        referenceId: claim.id,
      })),
    );
    return { listingCancelled: true, cancelledClaims: claims.length };
  }

  /**
   * Suspends or bans a user and stops what they had open: their active listings (with the
   * claims on them) and recurring schedules as a Donor, and their open claims as a Recipient,
   * whose accepted quantities go back to the listings.
   */
  private async restrictUser(
    client: PoolClient,
    userId: string,
    status: 'suspended' | 'banned',
    notifications: InAppNotification[],
  ) {
    await client.query(`UPDATE public.users SET status = $2, updated_at = NOW() WHERE id = $1`, [
      userId,
      status,
    ]);

    const listings = await client.query<{ id: string; title: string }>(
      `UPDATE public.listings SET status = 'cancelled', updated_at = NOW()
       WHERE donor_id = $1 AND status = ANY($2::public.listing_status[])
       RETURNING id, title`,
      [userId, ACTIVE_LISTING_STATUSES],
    );
    await client.query(
      `UPDATE public.recurring_listing_schedules SET is_active = FALSE, updated_at = NOW()
       WHERE donor_id = $1 AND is_active`,
      [userId],
    );
    const titles = new Map(listings.rows.map((row) => [row.id, row.title]));
    const donorClaims = listings.rows.length
      ? await this.cancelClaims(
          client,
          `listing_id = ANY($1::uuid[])`,
          [listings.rows.map((row) => row.id)],
          'donor_unavailable',
        )
      : [];
    notifications.push(
      ...donorClaims.map<InAppNotification>((claim) => ({
        userId: claim.recipient_id,
        eventType: 'claim_cancelled',
        titleEn: 'Listing no longer available',
        titleBn: 'তালিকাটি আর পাওয়া যাচ্ছে না',
        bodyEn: `"${titles.get(claim.listing_id)}" is no longer available, so your claim was cancelled.`,
        bodyBn: `"${titles.get(claim.listing_id)}" আর পাওয়া যাচ্ছে না, তাই আপনার দাবি বাতিল হয়েছে।`,
        referenceType: 'claim',
        referenceId: claim.id,
      })),
    );

    const recipientClaims = await this.cancelClaims(
      client,
      `recipient_id = $1`,
      [userId],
      'recipient_unavailable',
    );
    const released = new Map<string, number>();
    for (const claim of recipientClaims.filter((c) => c.status === 'accepted')) {
      released.set(claim.listing_id, (released.get(claim.listing_id) ?? 0) + claim.quantity);
    }
    if (released.size > 0) {
      await client.query(
        `UPDATE public.listings l
         SET remaining_quantity = LEAST(l.quantity, l.remaining_quantity + r.quantity),
             status = CASE WHEN l.status = 'fully_claimed' AND l.expires_at > NOW()
               THEN 'listed'::public.listing_status ELSE l.status END,
             updated_at = NOW()
         FROM unnest($1::uuid[], $2::numeric[]) AS r(listing_id, quantity)
         WHERE l.id = r.listing_id AND l.status IN ('listed', 'paused', 'fully_claimed')`,
        [[...released.keys()], [...released.values()]],
      );
    }
    notifications.push(
      ...recipientClaims.map<InAppNotification>((claim) => ({
        userId: claim.donor_id,
        eventType: 'claim_cancelled',
        titleEn: 'Claim cancelled',
        titleBn: 'দাবি বাতিল',
        bodyEn: `A claim on "${claim.listing_title}" was cancelled because the organization is no longer active${claim.status === 'accepted' ? '; the quantity is back on your listing' : ''}.`,
        bodyBn: `প্রতিষ্ঠানটি আর সক্রিয় না থাকায় "${claim.listing_title}" এর একটি দাবি বাতিল হয়েছে${claim.status === 'accepted' ? '; পরিমাণ আপনার তালিকায় ফেরত গেছে' : ''}।`,
        referenceType: 'claim',
        referenceId: claim.id,
      })),
    );

    return {
      cancelledListings: listings.rows.length,
      cancelledClaims: donorClaims.length + recipientClaims.length,
    };
  }

  /** Cancels open claims matching `where`, returning what they were. */
  private async cancelClaims(
    client: PoolClient,
    where: string,
    params: unknown[],
    reason: string,
  ) {
    const result = await client.query<{
      id: string;
      listing_id: string;
      recipient_id: string;
      donor_id: string;
      listing_title: string;
      quantity: number;
      status: 'claimed' | 'accepted';
    }>(
      `WITH open_claims AS (
         SELECT id, status FROM public.claims
         WHERE ${where} AND status IN ('claimed', 'accepted')
         FOR UPDATE
       )
       UPDATE public.claims c
       SET status = 'cancelled', decline_or_cancel_reason = $${params.length + 1}, cancelled_at = NOW(),
           updated_at = NOW()
       FROM open_claims oc, public.listings l
       WHERE c.id = oc.id AND l.id = c.listing_id
       RETURNING c.id, c.listing_id, c.recipient_id, l.donor_id, l.title AS listing_title,
         c.quantity::float8 AS quantity, oc.status`,
      [...params, reason],
    );
    return result.rows;
  }

  private async revokeSessions(userId: string) {
    const { error } = await this.databaseService.supabaseAdmin.auth.admin.updateUserById(userId, {
      ban_duration: AUTH_BAN_DURATION,
    });
    if (error) {
      // The API already refuses the account on every request; this only stops token refresh
      this.logger.error(`Could not revoke Supabase sessions for ${userId}: ${error.message}`);
    }
  }

  private async resolveTarget(
    user: AuthenticatedUser,
    input: CreateReportInput,
  ): Promise<ResolvedTarget> {
    const food = input.category === 'food_safety_or_quality';
    if (food && user.role !== 'recipient') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Only recipients can report a food quality or safety problem',
      });
    }

    if (input.targetType === 'user') {
      if (input.targetId === user.id) throw this.validation('targetId', 'You cannot report yourself');
      const target = await this.databaseService.query(`SELECT id FROM public.users WHERE id = $1`, [
        input.targetId,
      ]);
      if (target.rows.length === 0) throw this.notFound('User not found');
      return { userId: input.targetId, listingId: null, claimId: null };
    }

    if (input.targetType === 'listing') {
      const target = await this.databaseService.query<{ donor_id: string; claimed: boolean }>(
        `SELECT l.donor_id, EXISTS (
           SELECT 1 FROM public.claims c
           WHERE c.listing_id = l.id AND c.recipient_id = $2
             AND c.status IN ('accepted', 'collected', 'closed')
         ) AS claimed
         FROM public.listings l WHERE l.id = $1`,
        [input.targetId, user.id],
      );
      const listing = target.rows[0];
      if (!listing) throw this.notFound('Listing not found');
      if (listing.donor_id === user.id) {
        throw this.validation('targetId', 'You cannot report your own listing');
      }
      if (food && !listing.claimed) {
        throw new ForbiddenException({
          errorCode: ERROR_CODES.FORBIDDEN,
          message: 'You can report food problems on food you collected or were given',
        });
      }
      return { userId: listing.donor_id, listingId: input.targetId, claimId: null };
    }

    const target = await this.databaseService.query<{
      recipient_id: string;
      donor_id: string;
      listing_id: string;
    }>(
      `SELECT c.recipient_id, l.donor_id, c.listing_id
       FROM public.claims c JOIN public.listings l ON l.id = c.listing_id
       WHERE c.id = $1`,
      [input.targetId],
    );
    const claim = target.rows[0];
    if (!claim) throw this.notFound('Claim not found');
    const isRecipient = claim.recipient_id === user.id;
    if (!isRecipient && claim.donor_id !== user.id) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Only the two parties of a claim can report it',
      });
    }
    return {
      userId: isRecipient ? claim.donor_id : claim.recipient_id,
      listingId: claim.listing_id,
      claimId: input.targetId,
    };
  }

  private async findReport(reportId: string): Promise<ReportRow | null> {
    const result = await this.databaseService.query<ReportRow>(
      `SELECT ${REPORT_COLUMNS} ${REPORT_FROM} WHERE r.id = $1`,
      [reportId],
    );
    return result.rows[0] ?? null;
  }

  private async signEvidence(paths: string[]): Promise<Map<string, string>> {
    const signed = new Map<string, string>();
    if (paths.length === 0) return signed;
    const { data, error } = await this.storage().createSignedUrls(
      paths,
      REPORT_EVIDENCE_SIGNED_URL_TTL_SECONDS,
    );
    if (error) this.logger.error(`Failed to sign report evidence: ${error.message}`);
    for (const item of data ?? []) {
      if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
    }
    return signed;
  }

  private page<T>(rows: ReportRow[], query: ListReportsQuery, map: (row: ReportRow) => T) {
    const totalItems = rows[0]?.total_count ?? 0;
    return {
      items: rows.map(map),
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }

  private targetLabel(row: ReportRow) {
    if (row.target_type === 'listing') return row.target_listing_title;
    if (row.target_type === 'claim') return row.target_listing_title ? `Claim on "${row.target_listing_title}"` : 'Claim';
    return row.target_user_name;
  }

  private mapForReporter(row: ReportRow) {
    return {
      id: row.id,
      targetType: row.target_type,
      targetId: row.target_claim_id ?? row.target_listing_id ?? row.target_user_id,
      targetLabel: this.targetLabel(row),
      category: row.category,
      description: row.description,
      evidenceCount: row.evidence_photos.length,
      status: row.status,
      actionTaken:
        row.status === 'resolved' && !!row.resolution_action && row.resolution_action !== 'none',
      reviewedAt: row.reviewed_at,
      createdAt: row.created_at,
    };
  }

  private mapForAdmin(row: ReportRow) {
    return {
      id: row.id,
      targetType: row.target_type,
      targetLabel: this.targetLabel(row),
      category: row.category,
      priority: row.category === 'food_safety_or_quality',
      description: row.description,
      evidenceCount: row.evidence_photos.length,
      status: row.status,
      resolutionAction: row.resolution_action,
      reporter: { id: row.reporter_id, name: row.reporter_name, email: row.reporter_email, role: row.reporter_role },
      targetUserId: row.target_user_id,
      targetUserName: row.target_user_name,
      targetUserStatus: row.target_user_status,
      listing: row.target_listing_id
        ? { id: row.target_listing_id, title: row.target_listing_title, status: row.target_listing_status }
        : null,
      claim: row.target_claim_id ? { id: row.target_claim_id, status: row.target_claim_status } : null,
      reviewedBy: row.reviewed_by ? { id: row.reviewed_by, name: row.reviewer_name } : null,
      reviewedAt: row.reviewed_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private storage() {
    return this.databaseService.supabaseAdmin.storage.from(STORAGE_BUCKETS.REPORT_EVIDENCE);
  }

  private validation(field: string, message: string) {
    return new BadRequestException({
      errorCode: ERROR_CODES.VALIDATION_ERROR,
      message,
      details: { [field]: [message] },
    });
  }

  private alreadyClosed(status: ReportStatus) {
    return new ConflictException({
      errorCode: ERROR_CODES.CONFLICT,
      message: `This report is already ${status}`,
    });
  }

  private notFound(message = 'Report not found') {
    return new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message });
  }
}

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AuthenticatedUser,
  CLAIM_ARRIVAL_EARLY_GRACE_MINUTES,
  CLAIM_STATUSES,
  type ClaimStatus,
  ERROR_CODES,
  type ListingStatus,
  MAX_HANDOVER_CODE_ATTEMPTS,
  MISSED_PICKUP_GRACE_MINUTES,
} from '@shareplate/common';
import type {
  CancelOrDeclineClaimInput,
  ConfirmHandoverInput,
  CreateClaimInput,
  MyClaimsQuery,
  UpdatePickupArrangementInput,
} from '@shareplate/validations';
import type { PoolClient } from 'pg';
import {
  generateHandoverCode,
  hashHandoverCode,
  verifyHandoverCode,
} from '../../common/utils/handover-code.util';
import { DatabaseService } from '../../database/database.service';
import { ImpactService } from '../impact/impact.service';
import { insertNotifications, type InAppNotification } from '../listings/listing-notifications';

type Timestamp = string | Date;

interface LockedListing {
  id: string;
  donor_id: string;
  title: string;
  status: ListingStatus;
  quantity: number;
  remaining_quantity: number;
  unit_code: string;
  expires_at: Timestamp;
  pickup_window_start: Timestamp;
  pickup_window_end: Timestamp;
  auto_accept_first_claim: boolean;
}

interface LockedClaim {
  id: string;
  listing_id: string;
  recipient_id: string;
  quantity: number;
  status: ClaimStatus;
  decline_or_cancel_reason: string | null;
  organization_name: string;
  handover_code_hash: string | null;
  handover_code_used_at: Timestamp | null;
}

interface HandoverSecretRow {
  code_plain: string;
  failed_attempts: number;
  used_at: Timestamp | null;
}

interface PickupLocationRow {
  exact_address: string;
  lat: number;
  lng: number;
  pickup_instructions: string | null;
  contact_phone: string;
}

/** The outcome of a code check, decided inside the transaction and reported after commit. */
type HandoverAttempt =
  | { outcome: 'closed' }
  | { outcome: 'invalid'; attemptsRemaining: number };

export interface ClaimRow {
  id: string;
  listing_id: string;
  recipient_id: string;
  organization_id: string;
  organization_name: string;
  organization_verified: boolean;
  quantity: number;
  status: ClaimStatus;
  collector_name: string | null;
  collector_phone: string | null;
  estimated_arrival_at: Timestamp | null;
  note_to_donor: string | null;
  decline_or_cancel_reason: string | null;
  accepted_at: Timestamp | null;
  collected_at: Timestamp | null;
  closed_at: Timestamp | null;
  cancelled_at: Timestamp | null;
  created_at: Timestamp;
  updated_at: Timestamp;
  listing_title: string;
  listing_status: ListingStatus;
  listing_quantity: number;
  listing_remaining_quantity: number;
  listing_photo: string | null;
  listing_pickup_window_start: Timestamp;
  listing_pickup_window_end: Timestamp;
  listing_expires_at: Timestamp;
  donor_id: string;
  donor_name: string;
  unit_id: string;
  unit_code: string;
  unit_name_en: string;
  unit_name_bn: string;
  area_id: string;
  area_name_en: string;
  area_name_bn: string;
  recipient_rating_average: number | null;
  recipient_rating_count: number;
  recipient_completed_handovers: number;
}

const CLAIM_COLUMNS = `
  c.id, c.listing_id, c.recipient_id, c.organization_id,
  o.name AS organization_name, o.verified_badge AS organization_verified,
  c.quantity::float8 AS quantity, c.status, c.collector_name, c.collector_phone,
  c.estimated_arrival_at, c.note_to_donor, c.decline_or_cancel_reason, c.accepted_at,
  c.collected_at, c.closed_at, c.cancelled_at, c.created_at, c.updated_at,
  l.title AS listing_title, l.status AS listing_status,
  l.quantity::float8 AS listing_quantity,
  l.remaining_quantity::float8 AS listing_remaining_quantity,
  l.photos[1] AS listing_photo,
  l.pickup_window_start AS listing_pickup_window_start,
  l.pickup_window_end AS listing_pickup_window_end,
  l.expires_at AS listing_expires_at,
  l.donor_id, du.name AS donor_name,
  mu.id AS unit_id, mu.code AS unit_code, mu.name_en AS unit_name_en, mu.name_bn AS unit_name_bn,
  a.id AS area_id, a.name_en AS area_name_en, a.name_bn AS area_name_bn,
  rs.average_rating::float8 AS recipient_rating_average,
  rs.rating_count AS recipient_rating_count,
  rs.completed_handovers AS recipient_completed_handovers`;

const CLAIM_FROM = `
  FROM public.claims c
  JOIN public.listings l ON l.id = c.listing_id
  JOIN public.organizations o ON o.id = c.organization_id
  JOIN public.users du ON du.id = l.donor_id
  JOIN public.measurement_units mu ON mu.id = l.unit_id
  JOIN public.areas a ON a.id = l.area_id
  CROSS JOIN LATERAL public.get_public_profile_stats(c.recipient_id) rs`;

/** Pending claims first, then accepted, then finished ones. */
const CLAIM_ORDER = `
  CASE c.status WHEN 'claimed' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, c.created_at`;

/** Listing statuses whose remaining quantity can still be given back by a cancellation. */
const RESTORABLE_LISTING_STATUSES: ListingStatus[] = ['listed', 'paused', 'fully_claimed'];

/** Claim statuses in which the matched Recipient may see the exact pickup point (FR-35). */
const HANDOVER_VISIBLE_STATUSES: ClaimStatus[] = ['accepted', 'collected', 'closed'];

/** Listings processed per missed-pickup transaction (Sec 7.2). */
const MISSED_PICKUP_BATCH_SIZE = 100;

@Injectable()
export class ClaimsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly impactService: ImpactService,
  ) {}

  /**
   * Submits a claim for part or all of a listing's remaining quantity (FR-24). Callers must
   * pass `VerifiedRecipientGuard` (FR-11), which sets `user.organizationId`. If the listing
   * auto-accepts its first claim and none has been accepted yet, the claim is accepted in the
   * same transaction (FR-25).
   */
  async createClaim(user: AuthenticatedUser, input: CreateClaimInput) {
    if (!user.organizationId) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED,
        message: 'Only verified Recipient organizations may claim food (FR-11)',
      });
    }

    const claimId = await this.databaseService.withTransaction(async (client) => {
      const listing = await this.lockListing(client, input.listingId);
      if (!listing) throw this.notFound('Listing not found');
      this.assertListingOpen(listing);
      if (input.quantity > listing.remaining_quantity) {
        throw this.insufficientQuantity(listing.remaining_quantity, listing.unit_code);
      }
      this.assertArrivalWithinWindow(input.estimatedArrivalAt, listing);

      let inserted;
      try {
        inserted = await client.query<{ id: string }>(
          `INSERT INTO public.claims (
             listing_id, recipient_id, organization_id, quantity, collector_name, collector_phone,
             estimated_arrival_at, note_to_donor
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          [
            listing.id,
            user.id,
            user.organizationId,
            input.quantity,
            input.collectorName,
            input.collectorPhone,
            input.estimatedArrivalAt,
            input.noteToDonor || null,
          ],
        );
      } catch (error) {
        if ((error as { code?: string }).code === '23505') {
          throw new ConflictException({
            errorCode: ERROR_CODES.CONFLICT,
            message: 'You already have an open claim on this listing',
          });
        }
        throw error;
      }
      const id = inserted.rows[0]!.id;
      const claim = await this.lockClaim(client, id);

      const notifications: InAppNotification[] = [];
      const shouldAutoAccept =
        listing.auto_accept_first_claim && !(await this.hasAcceptedClaim(client, listing.id));

      if (shouldAutoAccept) {
        notifications.push(...(await this.acceptLocked(client, listing, claim!)));
        notifications.push({
          userId: listing.donor_id,
          eventType: 'claim_received',
          titleEn: 'Claim auto-accepted',
          titleBn: 'দাবি স্বয়ংক্রিয়ভাবে গৃহীত',
          bodyEn: `${claim!.organization_name} claimed ${input.quantity} ${listing.unit_code} of "${listing.title}". It was accepted automatically.`,
          bodyBn: `${claim!.organization_name} "${listing.title}" থেকে ${input.quantity} ${listing.unit_code} দাবি করেছে। এটি স্বয়ংক্রিয়ভাবে গৃহীত হয়েছে।`,
          referenceType: 'claim',
          referenceId: id,
        });
      } else {
        notifications.push({
          userId: listing.donor_id,
          eventType: 'claim_received',
          titleEn: 'New claim received',
          titleBn: 'নতুন দাবি এসেছে',
          bodyEn: `${claim!.organization_name} wants ${input.quantity} ${listing.unit_code} of "${listing.title}". Review it to accept or decline.`,
          bodyBn: `${claim!.organization_name} "${listing.title}" থেকে ${input.quantity} ${listing.unit_code} চায়। গ্রহণ বা প্রত্যাখ্যান করতে দেখুন।`,
          referenceType: 'claim',
          referenceId: id,
        });
      }

      await insertNotifications(client, notifications);
      return id;
    });

    return this.getClaim(claimId);
  }

  /**
   * Accepts a pending claim (FR-25, FR-26, Sec 8.3). The listing row is locked first, so
   * concurrent acceptances are serialized and remaining quantity can never drop below zero.
   */
  async acceptClaim(user: AuthenticatedUser, claimId: string) {
    await this.databaseService.withTransaction(async (client) => {
      const { listing, claim } = await this.lockClaimWithListing(client, claimId);
      this.assertListingDonor(user, listing);

      if (claim.status === 'declined' && claim.decline_or_cancel_reason === 'fully_claimed') {
        throw this.insufficientQuantity(0, listing.unit_code);
      }
      if (claim.status !== 'claimed') {
        throw this.claimStateConflict(claim.status);
      }
      if (listing.status === 'fully_claimed' || claim.quantity > listing.remaining_quantity) {
        throw this.insufficientQuantity(listing.remaining_quantity, listing.unit_code);
      }
      this.assertListingOpen(listing);

      const notifications = await this.acceptLocked(client, listing, claim);
      await insertNotifications(client, notifications);
    });

    return this.getClaim(claimId);
  }

  /** Declines a pending claim with an optional reason shared with the Recipient (FR-25). */
  async declineClaim(user: AuthenticatedUser, claimId: string, input: CancelOrDeclineClaimInput) {
    const reason = input.reason?.trim() || null;

    await this.databaseService.withTransaction(async (client) => {
      const { listing, claim } = await this.lockClaimWithListing(client, claimId);
      this.assertListingDonor(user, listing);
      if (claim.status !== 'claimed') throw this.claimStateConflict(claim.status);

      await client.query(
        `UPDATE public.claims
         SET status = 'declined', decline_or_cancel_reason = $2, updated_at = NOW()
         WHERE id = $1`,
        [claimId, reason],
      );

      await insertNotifications(client, [
        {
          userId: claim.recipient_id,
          eventType: 'claim_declined',
          titleEn: 'Claim declined',
          titleBn: 'দাবি প্রত্যাখ্যাত',
          bodyEn: `The donor declined your claim on "${listing.title}".${reason ? ` Reason: ${reason}` : ''}`,
          bodyBn: `দাতা "${listing.title}" এ আপনার দাবি প্রত্যাখ্যান করেছেন।${reason ? ` কারণ: ${reason}` : ''}`,
          referenceType: 'claim',
          referenceId: claimId,
        },
      ]);
    });

    return this.getClaim(claimId);
  }

  /**
   * Cancels a claim before pickup, by its Recipient or the listing's Donor (FR-27). Cancelling
   * an accepted claim gives its quantity back to the listing and reopens a fully claimed
   * listing that has not expired.
   */
  async cancelClaim(user: AuthenticatedUser, claimId: string, input: CancelOrDeclineClaimInput) {
    await this.databaseService.withTransaction(async (client) => {
      const { listing, claim } = await this.lockClaimWithListing(client, claimId);
      const byRecipient = claim.recipient_id === user.id;
      const byDonor = listing.donor_id === user.id;
      if (!byRecipient && !byDonor) {
        throw new ForbiddenException({
          errorCode: ERROR_CODES.FORBIDDEN,
          message: 'Only the claiming Recipient or the listing Donor can cancel this claim',
        });
      }
      if (claim.status !== 'claimed' && claim.status !== 'accepted') {
        throw this.claimStateConflict(claim.status);
      }

      const reason =
        input.reason?.trim() || (byRecipient ? 'cancelled_by_recipient' : 'cancelled_by_donor');
      await client.query(
        `UPDATE public.claims
         SET status = 'cancelled', decline_or_cancel_reason = $2, cancelled_at = NOW(),
             updated_at = NOW()
         WHERE id = $1`,
        [claimId, reason],
      );

      if (claim.status === 'accepted' && RESTORABLE_LISTING_STATUSES.includes(listing.status)) {
        const remaining = Math.min(
          listing.quantity,
          round2(listing.remaining_quantity + claim.quantity),
        );
        const reopen =
          listing.status === 'fully_claimed' &&
          new Date(listing.expires_at).getTime() > Date.now();
        await client.query(
          `UPDATE public.listings
           SET remaining_quantity = $2,
               status = CASE WHEN $3::boolean THEN 'listed'::public.listing_status ELSE status END,
               updated_at = NOW()
           WHERE id = $1`,
          [listing.id, remaining, reopen],
        );
      }

      const readableReason = input.reason?.trim();
      await insertNotifications(client, [
        byRecipient
          ? {
              userId: listing.donor_id,
              eventType: 'claim_cancelled',
              titleEn: 'Claim cancelled',
              titleBn: 'দাবি বাতিল',
              bodyEn: `${claim.organization_name} cancelled their claim on "${listing.title}".${readableReason ? ` Reason: ${readableReason}` : ''}`,
              bodyBn: `${claim.organization_name} "${listing.title}" এ তাদের দাবি বাতিল করেছে।${readableReason ? ` কারণ: ${readableReason}` : ''}`,
              referenceType: 'claim',
              referenceId: claimId,
            }
          : {
              userId: claim.recipient_id,
              eventType: 'claim_cancelled',
              titleEn: 'Claim cancelled by donor',
              titleBn: 'দাতা দাবি বাতিল করেছেন',
              bodyEn: `The donor cancelled your claim on "${listing.title}".${readableReason ? ` Reason: ${readableReason}` : ''}`,
              bodyBn: `দাতা "${listing.title}" এ আপনার দাবি বাতিল করেছেন।${readableReason ? ` কারণ: ${readableReason}` : ''}`,
              referenceType: 'claim',
              referenceId: claimId,
            },
      ]);
    });

    return this.getClaim(claimId);
  }

  /**
   * A Recipient's own claims, or for a Donor the claims on their listings (FR-33), with
   * per-status counts for tabs.
   */
  async listMyClaims(user: AuthenticatedUser, query: MyClaimsQuery) {
    const ownerFilter =
      user.role === 'donor' ? 'l.donor_id = $1' : user.role === 'admin' ? '$1::uuid IS NOT NULL' : 'c.recipient_id = $1';
    const statuses = query.status?.length ? query.status : null;

    const [rows, counts] = await Promise.all([
      this.databaseService.query<ClaimRow & { total_count: number }>(
        `SELECT ${CLAIM_COLUMNS}, COUNT(*) OVER()::int AS total_count
         ${CLAIM_FROM}
         WHERE ${ownerFilter}
           AND ($2::public.claim_status[] IS NULL OR c.status = ANY($2::public.claim_status[]))
         ORDER BY ${CLAIM_ORDER} DESC
         LIMIT $3 OFFSET $4`,
        [user.id, statuses, query.limit, (query.page - 1) * query.limit],
      ),
      this.databaseService.query<{ status: ClaimStatus; total: number }>(
        `SELECT c.status, COUNT(*)::int AS total
         FROM public.claims c
         JOIN public.listings l ON l.id = c.listing_id
         WHERE ${ownerFilter}
         GROUP BY c.status`,
        [user.id],
      ),
    ]);

    const byStatus = new Map(counts.rows.map((row) => [row.status, row.total]));
    const totalItems = rows.rows[0]?.total_count ?? 0;
    return {
      items: rows.rows.map((row) => this.mapClaim(row)),
      statusCounts: Object.fromEntries(
        CLAIM_STATUSES.map((status) => [status, byStatus.get(status) ?? 0]),
      ) as Record<ClaimStatus, number>,
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }

  /** All claims on one listing, for its Donor or an admin (FR-25). */
  async listListingClaims(user: AuthenticatedUser, listingId: string) {
    const listing = await this.databaseService.query<{ donor_id: string }>(
      `SELECT donor_id FROM public.listings WHERE id = $1`,
      [listingId],
    );
    if (!listing.rows[0]) throw this.notFound('Listing not found');
    if (listing.rows[0].donor_id !== user.id && user.role !== 'admin') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Only the listing donor can view its claims',
      });
    }

    const result = await this.databaseService.query<ClaimRow>(
      `SELECT ${CLAIM_COLUMNS} ${CLAIM_FROM}
       WHERE c.listing_id = $1
       ORDER BY ${CLAIM_ORDER} ASC`,
      [listingId],
    );
    return result.rows.map((row) => this.mapClaim(row));
  }

  /** One claim, for its Recipient, the listing's Donor or an admin (FR-33). */
  async getClaimForUser(user: AuthenticatedUser, claimId: string) {
    const claim = await this.getClaim(claimId);
    if (
      claim.recipientId !== user.id &&
      claim.listing.donorId !== user.id &&
      user.role !== 'admin'
    ) {
      throw this.notParty();
    }
    return claim;
  }

  /**
   * Lets the Recipient name who collects an open claim and when (FR-29). The time must fall
   * within the listing's pickup window; the Donor is told when an accepted claim changes.
   */
  async updatePickupArrangement(
    user: AuthenticatedUser,
    claimId: string,
    input: UpdatePickupArrangementInput,
  ) {
    await this.databaseService.withTransaction(async (client) => {
      const { listing, claim } = await this.lockClaimWithListing(client, claimId);
      if (claim.recipient_id !== user.id) {
        throw new ForbiddenException({
          errorCode: ERROR_CODES.FORBIDDEN,
          message: 'Only the claiming Recipient can arrange this pickup',
        });
      }
      if (claim.status !== 'claimed' && claim.status !== 'accepted') {
        throw this.claimStateConflict(claim.status);
      }
      this.assertArrivalWithinWindow(input.estimatedArrivalAt, listing);

      await client.query(
        `UPDATE public.claims
         SET collector_name = $2, collector_phone = $3, estimated_arrival_at = $4,
             updated_at = NOW()
         WHERE id = $1`,
        [claimId, input.collectorName, input.collectorPhone, input.estimatedArrivalAt],
      );

      if (claim.status === 'accepted') {
        await insertNotifications(client, [
          {
            userId: listing.donor_id,
            eventType: 'pickup_updated',
            titleEn: 'Pickup details updated',
            titleBn: 'পিকআপের তথ্য হালনাগাদ হয়েছে',
            bodyEn: `${claim.organization_name} updated the pickup for "${listing.title}": ${input.collectorName} will collect it.`,
            bodyBn: `${claim.organization_name} "${listing.title}" এর পিকআপ হালনাগাদ করেছে: ${input.collectorName} সংগ্রহ করবেন।`,
            referenceType: 'claim',
            referenceId: claimId,
          },
        ]);
      }
    });

    return this.getClaim(claimId);
  }

  /**
   * Pickup coordination details for the two parties of a claim. The exact address, pin and
   * contact phone are revealed only once the claim is accepted (FR-35); the handover code is
   * returned only to the Recipient, and only while it can still be used (FR-34).
   */
  async getHandoverDetails(user: AuthenticatedUser, claimId: string) {
    const claim = await this.getClaim(claimId);
    const isRecipient = claim.recipientId === user.id;
    const isDonor = claim.listing.donorId === user.id;
    if (!isRecipient && !isDonor) throw this.notParty();
    if (!HANDOVER_VISIBLE_STATUSES.includes(claim.status)) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Pickup details are shared once the donor accepts the claim',
      });
    }

    const [location, secret, rating] = await Promise.all([
      this.databaseService.query<PickupLocationRow>(
        `SELECT exact_address, ST_Y(exact_location::geometry) AS lat,
           ST_X(exact_location::geometry) AS lng, pickup_instructions, contact_phone
         FROM public.listing_private_locations
         WHERE listing_id = $1`,
        [claim.listing.id],
      ),
      this.databaseService.query<HandoverSecretRow>(
        `SELECT code_plain, failed_attempts, used_at
         FROM public.claim_handover_secrets
         WHERE claim_id = $1`,
        [claimId],
      ),
      this.databaseService.query<{ score: number; comment: string | null; created_at: Timestamp }>(
        `SELECT score, comment, created_at FROM public.ratings
         WHERE claim_id = $1 AND rater_id = $2`,
        [claimId, user.id],
      ),
    ]);

    const pickup = location.rows[0];
    const code = secret.rows[0];
    const failedAttempts = code?.failed_attempts ?? 0;
    const viewerRating = rating.rows[0];

    return {
      claim,
      viewerRole: isRecipient ? ('recipient' as const) : ('donor' as const),
      pickup: pickup
        ? {
            exactAddress: pickup.exact_address,
            lat: pickup.lat,
            lng: pickup.lng,
            pickupInstructions: pickup.pickup_instructions,
            contactPhone: pickup.contact_phone,
          }
        : null,
      handoverCode: isRecipient && claim.status === 'accepted' && code ? code.code_plain : null,
      handover: {
        usedAt: code?.used_at ?? null,
        attemptsRemaining: Math.max(0, MAX_HANDOVER_CODE_ATTEMPTS - failedAttempts),
        locked: claim.status === 'accepted' && failedAttempts >= MAX_HANDOVER_CODE_ATTEMPTS,
      },
      rating: {
        canRate: claim.status === 'closed' && !viewerRating,
        viewerRating: viewerRating
          ? {
              score: viewerRating.score,
              comment: viewerRating.comment,
              createdAt: viewerRating.created_at,
            }
          : null,
      },
    };
  }

  /**
   * The Donor enters the code the collector shows at pickup (FR-34, Sec 6.2). A valid code
   * closes the claim (`accepted` -> `collected` -> `closed`), records the handover in the
   * impact ledger (FR-48), closes a fully collected listing and notifies both parties. Wrong
   * codes are counted, and confirmation locks after `MAX_HANDOVER_CODE_ATTEMPTS`.
   */
  async confirmHandover(user: AuthenticatedUser, claimId: string, input: ConfirmHandoverInput) {
    const attempt = await this.databaseService.withTransaction<HandoverAttempt>(async (client) => {
      const { listing, claim } = await this.lockClaimWithListing(client, claimId);
      if (listing.donor_id !== user.id) {
        throw new ForbiddenException({
          errorCode: ERROR_CODES.FORBIDDEN,
          message: 'Only the listing donor can confirm this handover',
        });
      }
      if (claim.handover_code_used_at) {
        throw new ConflictException({
          errorCode: ERROR_CODES.HANDOVER_CODE_ALREADY_USED,
          message: 'This handover code has already been used',
        });
      }
      if (claim.status !== 'accepted') throw this.claimStateConflict(claim.status);

      const secret = await client.query<HandoverSecretRow>(
        `SELECT code_plain, failed_attempts, used_at
         FROM public.claim_handover_secrets
         WHERE claim_id = $1
         FOR UPDATE`,
        [claimId],
      );
      const failedAttempts = secret.rows[0]?.failed_attempts ?? 0;
      if (failedAttempts >= MAX_HANDOVER_CODE_ATTEMPTS) throw this.handoverLocked();
      if (!claim.handover_code_hash || !secret.rows[0]) {
        throw new ConflictException({
          errorCode: ERROR_CODES.CONFLICT,
          message: 'This claim has no handover code',
        });
      }

      if (!(await verifyHandoverCode(input.handoverCode, claim.handover_code_hash))) {
        // Committed before the error is raised, so wrong guesses always count
        await client.query(
          `UPDATE public.claim_handover_secrets
           SET failed_attempts = failed_attempts + 1
           WHERE claim_id = $1`,
          [claimId],
        );
        return {
          outcome: 'invalid',
          attemptsRemaining: MAX_HANDOVER_CODE_ATTEMPTS - failedAttempts - 1,
        };
      }

      await client.query(
        `UPDATE public.claims
         SET status = 'closed', collected_at = NOW(), closed_at = NOW(),
             handover_code_used_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [claimId],
      );
      await client.query(
        `UPDATE public.claim_handover_secrets SET used_at = NOW() WHERE claim_id = $1`,
        [claimId],
      );
      const impact = await this.impactService.recordCompletedHandover(client, claimId);

      // Everything is collected once nothing is left and no claim is still open
      await client.query(
        `UPDATE public.listings l
         SET status = 'closed', updated_at = NOW()
         WHERE l.id = $1
           AND l.status = 'fully_claimed'
           AND l.remaining_quantity = 0
           AND NOT EXISTS (
             SELECT 1 FROM public.claims c
             WHERE c.listing_id = l.id AND c.status IN ('claimed', 'accepted')
           )`,
        [listing.id],
      );

      const meals = impact.estimatedMeals;
      await insertNotifications(client, [
        {
          userId: claim.recipient_id,
          eventType: 'handover_completed',
          titleEn: 'Handover complete',
          titleBn: 'হস্তান্তর সম্পন্ন',
          bodyEn: `You collected ${claim.quantity} ${listing.unit_code} of "${listing.title}". Thank you! Rate the donor to help others.`,
          bodyBn: `আপনি "${listing.title}" থেকে ${claim.quantity} ${listing.unit_code} সংগ্রহ করেছেন। ধন্যবাদ! অন্যদের সাহায্যে দাতাকে রেটিং দিন।`,
          referenceType: 'claim',
          referenceId: claimId,
        },
        {
          userId: listing.donor_id,
          eventType: 'handover_completed',
          titleEn: 'Handover complete',
          titleBn: 'হস্তান্তর সম্পন্ন',
          bodyEn: `${claim.organization_name} collected ${claim.quantity} ${listing.unit_code} of "${listing.title}" (about ${meals} meals).`,
          bodyBn: `${claim.organization_name} "${listing.title}" থেকে ${claim.quantity} ${listing.unit_code} সংগ্রহ করেছে (প্রায় ${meals} বেলার খাবার)।`,
          referenceType: 'claim',
          referenceId: claimId,
        },
      ]);
      return { outcome: 'closed' };
    });

    if (attempt.outcome === 'invalid') {
      if (attempt.attemptsRemaining <= 0) throw this.handoverLocked();
      const message = `Incorrect handover code. ${attempt.attemptsRemaining} attempt${attempt.attemptsRemaining === 1 ? '' : 's'} left.`;
      throw new BadRequestException({
        errorCode: ERROR_CODES.INVALID_HANDOVER_CODE,
        message,
        details: {
          handoverCode: [message],
          attemptsRemaining: [String(attempt.attemptsRemaining)],
        },
      });
    }

    return this.getClaim(claimId);
  }

  /**
   * Cancels accepted claims whose pickup window closed more than the grace period ago without
   * a handover (Sec 7.2), gives their quantity back to listings that have not expired, and
   * notifies both parties. Listings locked by a concurrent handover are retried next run.
   * Returns the number of claims cancelled.
   */
  async processMissedPickups(): Promise<number> {
    let total = 0;

    for (;;) {
      const { listings, cancelled } = await this.databaseService.withTransaction(async (client) => {
        const due = await client.query<{
          id: string;
          donor_id: string;
          title: string;
          unit_code: string;
          expires_at: Timestamp;
        }>(
          `SELECT l.id, l.donor_id, l.title, mu.code AS unit_code, l.expires_at
           FROM public.listings l
           JOIN public.measurement_units mu ON mu.id = l.unit_id
           WHERE l.pickup_window_end + make_interval(mins => $1) < NOW()
             AND EXISTS (
               SELECT 1 FROM public.claims c
               WHERE c.listing_id = l.id AND c.status = 'accepted'
             )
           ORDER BY l.pickup_window_end
           LIMIT $2
           FOR UPDATE OF l SKIP LOCKED`,
          [MISSED_PICKUP_GRACE_MINUTES, MISSED_PICKUP_BATCH_SIZE],
        );
        if (due.rows.length === 0) return { listings: 0, cancelled: 0 };

        const claims = await client.query<{
          id: string;
          listing_id: string;
          recipient_id: string;
          quantity: number;
          organization_name: string;
        }>(
          `UPDATE public.claims c
           SET status = 'cancelled', decline_or_cancel_reason = 'missed_pickup_window',
               cancelled_at = NOW(), updated_at = NOW()
           FROM public.organizations o
           WHERE o.id = c.organization_id
             AND c.listing_id = ANY($1::uuid[])
             AND c.status = 'accepted'
           RETURNING c.id, c.listing_id, c.recipient_id, c.quantity::float8 AS quantity,
             o.name AS organization_name`,
          [due.rows.map((row) => row.id)],
        );

        const released = new Map<string, number>();
        for (const claim of claims.rows) {
          released.set(claim.listing_id, round2((released.get(claim.listing_id) ?? 0) + claim.quantity));
        }
        const restored = await client.query<{ id: string }>(
          `UPDATE public.listings l
           SET remaining_quantity = LEAST(l.quantity, l.remaining_quantity + r.quantity),
               status = CASE WHEN l.status = 'fully_claimed'
                 THEN 'listed'::public.listing_status ELSE l.status END,
               updated_at = NOW()
           FROM unnest($1::uuid[], $2::numeric[]) AS r(listing_id, quantity)
           WHERE l.id = r.listing_id
             AND l.status IN ('listed', 'paused', 'fully_claimed')
             AND l.expires_at > NOW()
           RETURNING l.id`,
          [[...released.keys()], [...released.values()]],
        );
        const restoredIds = new Set(restored.rows.map((row) => row.id));

        const listingById = new Map(due.rows.map((row) => [row.id, row]));
        await insertNotifications(
          client,
          claims.rows.flatMap<InAppNotification>((claim) => {
            const listing = listingById.get(claim.listing_id)!;
            const returned = restoredIds.has(listing.id);
            return [
              {
                userId: claim.recipient_id,
                eventType: 'claim_cancelled',
                titleEn: 'Pickup window missed',
                titleBn: 'পিকআপের সময় পার হয়ে গেছে',
                bodyEn: `"${listing.title}" was not collected within its pickup window, so your claim was cancelled.`,
                bodyBn: `পিকআপের সময়ের মধ্যে "${listing.title}" সংগ্রহ করা হয়নি, তাই আপনার দাবি বাতিল হয়েছে।`,
                referenceType: 'claim',
                referenceId: claim.id,
              },
              {
                userId: listing.donor_id,
                eventType: 'claim_cancelled',
                titleEn: 'Pickup missed',
                titleBn: 'পিকআপ হয়নি',
                bodyEn: `${claim.organization_name} did not collect ${claim.quantity} ${listing.unit_code} of "${listing.title}". The claim was cancelled${returned ? ' and the quantity returned to your listing' : ''}.`,
                bodyBn: `${claim.organization_name} "${listing.title}" থেকে ${claim.quantity} ${listing.unit_code} সংগ্রহ করেনি। দাবিটি বাতিল হয়েছে${returned ? ' এবং পরিমাণ আপনার তালিকায় ফেরত গেছে' : ''}।`,
                referenceType: 'claim',
                referenceId: claim.id,
              },
            ];
          }),
        );

        return { listings: due.rows.length, cancelled: claims.rows.length };
      });

      total += cancelled;
      if (listings < MISSED_PICKUP_BATCH_SIZE) break;
    }

    return total;
  }

  /**
   * Accepts `claim` on the locked `listing`: deducts the quantity, marks a listing with
   * nothing left `fully_claimed` and declines its other pending claims, and issues the
   * one-time handover code (hash on the claim, plaintext only for the Recipient). Returns
   * the notifications to send.
   */
  private async acceptLocked(
    client: PoolClient,
    listing: LockedListing,
    claim: LockedClaim,
  ): Promise<InAppNotification[]> {
    const remaining = round2(listing.remaining_quantity - claim.quantity);
    if (remaining < 0) throw this.insufficientQuantity(listing.remaining_quantity, listing.unit_code);

    await client.query(
      `UPDATE public.listings
       SET remaining_quantity = $2,
           status = CASE WHEN $2::numeric = 0 THEN 'fully_claimed'::public.listing_status ELSE status END,
           updated_at = NOW()
       WHERE id = $1`,
      [listing.id, remaining],
    );

    const code = generateHandoverCode();
    await client.query(
      `UPDATE public.claims
       SET status = 'accepted', accepted_at = NOW(), handover_code_hash = $2, updated_at = NOW()
       WHERE id = $1`,
      [claim.id, await hashHandoverCode(code)],
    );
    await client.query(
      `INSERT INTO public.claim_handover_secrets (claim_id, recipient_id, code_plain)
       VALUES ($1, $2, $3)`,
      [claim.id, claim.recipient_id, code],
    );

    listing.remaining_quantity = remaining;
    if (remaining === 0) listing.status = 'fully_claimed';

    const notifications: InAppNotification[] = [
      {
        userId: claim.recipient_id,
        eventType: 'claim_accepted',
        titleEn: 'Claim accepted',
        titleBn: 'দাবি গৃহীত',
        bodyEn: `Your claim for ${claim.quantity} ${listing.unit_code} of "${listing.title}" was accepted. Open it for the pickup address and handover code.`,
        bodyBn: `"${listing.title}" থেকে ${claim.quantity} ${listing.unit_code} এর জন্য আপনার দাবি গৃহীত হয়েছে। পিকআপ ঠিকানা ও হস্তান্তর কোড দেখতে খুলুন।`,
        referenceType: 'claim',
        referenceId: claim.id,
      },
    ];

    if (remaining === 0) {
      const declined = await client.query<{ id: string; recipient_id: string }>(
        `UPDATE public.claims
         SET status = 'declined', decline_or_cancel_reason = 'fully_claimed', updated_at = NOW()
         WHERE listing_id = $1 AND status = 'claimed' AND id <> $2
         RETURNING id, recipient_id`,
        [listing.id, claim.id],
      );
      notifications.push(
        ...declined.rows.map<InAppNotification>((row) => ({
          userId: row.recipient_id,
          eventType: 'claim_declined',
          titleEn: 'Listing fully claimed',
          titleBn: 'তালিকা সম্পূর্ণ দাবি হয়ে গেছে',
          bodyEn: `All of "${listing.title}" has been claimed, so your request could not be accepted.`,
          bodyBn: `"${listing.title}" এর সব খাবার দাবি হয়ে গেছে, তাই আপনার অনুরোধ গ্রহণ করা যায়নি।`,
          referenceType: 'claim',
          referenceId: row.id,
        })),
      );
    }

    return notifications;
  }

  async getClaim(claimId: string) {
    const result = await this.databaseService.query<ClaimRow>(
      `SELECT ${CLAIM_COLUMNS} ${CLAIM_FROM} WHERE c.id = $1`,
      [claimId],
    );
    const row = result.rows[0];
    if (!row) throw this.notFound('Claim not found');
    return this.mapClaim(row);
  }

  private async lockListing(client: PoolClient, listingId: string): Promise<LockedListing | null> {
    const result = await client.query<LockedListing>(
      `SELECT l.id, l.donor_id, l.title, l.status, l.quantity::float8 AS quantity,
         l.remaining_quantity::float8 AS remaining_quantity, mu.code AS unit_code, l.expires_at,
         l.pickup_window_start, l.pickup_window_end, l.auto_accept_first_claim
       FROM public.listings l
       JOIN public.measurement_units mu ON mu.id = l.unit_id
       WHERE l.id = $1
       FOR UPDATE OF l`,
      [listingId],
    );
    return result.rows[0] ?? null;
  }

  private async lockClaim(client: PoolClient, claimId: string): Promise<LockedClaim | null> {
    const result = await client.query<LockedClaim>(
      `SELECT c.id, c.listing_id, c.recipient_id, c.quantity::float8 AS quantity, c.status,
         c.decline_or_cancel_reason, o.name AS organization_name, c.handover_code_hash,
         c.handover_code_used_at
       FROM public.claims c
       JOIN public.organizations o ON o.id = c.organization_id
       WHERE c.id = $1
       FOR UPDATE OF c`,
      [claimId],
    );
    return result.rows[0] ?? null;
  }

  /** Locks the listing, then the claim, in the same order as `createClaim` to avoid deadlocks. */
  private async lockClaimWithListing(client: PoolClient, claimId: string) {
    const ref = await client.query<{ listing_id: string }>(
      `SELECT listing_id FROM public.claims WHERE id = $1`,
      [claimId],
    );
    if (!ref.rows[0]) throw this.notFound('Claim not found');
    const listing = await this.lockListing(client, ref.rows[0].listing_id);
    const claim = await this.lockClaim(client, claimId);
    if (!listing || !claim) throw this.notFound('Claim not found');
    return { listing, claim };
  }

  private async hasAcceptedClaim(client: PoolClient, listingId: string): Promise<boolean> {
    const result = await client.query(
      `SELECT 1 FROM public.claims
       WHERE listing_id = $1 AND status IN ('accepted', 'collected', 'closed')
       LIMIT 1`,
      [listingId],
    );
    return result.rows.length > 0;
  }

  /** No claims after expiry, after the pickup window, or when not listed (Sec 6.2). */
  private assertListingOpen(listing: LockedListing) {
    const now = Date.now();
    if (
      listing.status !== 'listed' ||
      new Date(listing.expires_at).getTime() <= now ||
      new Date(listing.pickup_window_end).getTime() <= now
    ) {
      throw new ConflictException({
        errorCode: ERROR_CODES.LISTING_NOT_AVAILABLE,
        message:
          listing.status === 'fully_claimed'
            ? 'This listing has been fully claimed'
            : 'This listing is no longer available for claims',
      });
    }
  }

  private assertArrivalWithinWindow(arrivalIso: string, listing: LockedListing) {
    const arrival = new Date(arrivalIso).getTime();
    const start =
      new Date(listing.pickup_window_start).getTime() - CLAIM_ARRIVAL_EARLY_GRACE_MINUTES * 60_000;
    const end = new Date(listing.pickup_window_end).getTime();
    const earliest = Math.max(start, Date.now() - 5 * 60_000);
    if (arrival < earliest || arrival > end) {
      const message = 'Choose a pickup time within the listing’s pickup window';
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message,
        details: { estimatedArrivalAt: [message] },
      });
    }
  }

  private assertListingDonor(user: AuthenticatedUser, listing: LockedListing) {
    if (listing.donor_id !== user.id) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Only the listing donor can respond to this claim',
      });
    }
  }

  private insufficientQuantity(remaining: number, unit: string) {
    const message = `Only ${remaining} ${unit} left on this listing`;
    return new ConflictException({
      errorCode: ERROR_CODES.INSUFFICIENT_REMAINING_QUANTITY,
      message,
      details: { quantity: [message], remainingQuantity: [String(remaining)] },
    });
  }

  private claimStateConflict(status: ClaimStatus) {
    return new ConflictException({
      errorCode: ERROR_CODES.CONFLICT,
      message: `This claim is already ${status}`,
    });
  }

  private notParty() {
    return new ForbiddenException({
      errorCode: ERROR_CODES.FORBIDDEN,
      message: 'Only the claiming Recipient or the listing Donor can view this claim',
    });
  }

  private handoverLocked() {
    return new HttpException(
      {
        errorCode: ERROR_CODES.RATE_LIMIT_EXCEEDED,
        message: `Handover confirmation is locked after ${MAX_HANDOVER_CODE_ATTEMPTS} incorrect codes. Contact support to complete this pickup.`,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  private notFound(message: string) {
    return new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message });
  }

  private mapClaim(row: ClaimRow) {
    return {
      id: row.id,
      status: row.status,
      quantity: row.quantity,
      collectorName: row.collector_name,
      collectorPhone: row.collector_phone,
      estimatedArrivalAt: row.estimated_arrival_at,
      noteToDonor: row.note_to_donor,
      reason: row.decline_or_cancel_reason,
      acceptedAt: row.accepted_at,
      collectedAt: row.collected_at,
      closedAt: row.closed_at,
      cancelledAt: row.cancelled_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      recipientId: row.recipient_id,
      organization: {
        id: row.organization_id,
        name: row.organization_name,
        verified: row.organization_verified,
        /** The claiming organization's track record, for the Donor (FR-47). */
        stats: {
          averageRating: row.recipient_rating_average ?? null,
          ratingCount: row.recipient_rating_count ?? 0,
          completedHandovers: row.recipient_completed_handovers ?? 0,
        },
      },
      listing: {
        id: row.listing_id,
        title: row.listing_title,
        status: row.listing_status,
        quantity: row.listing_quantity,
        remainingQuantity: row.listing_remaining_quantity,
        photo: row.listing_photo,
        pickupWindowStart: row.listing_pickup_window_start,
        pickupWindowEnd: row.listing_pickup_window_end,
        expiresAt: row.listing_expires_at,
        donorId: row.donor_id,
        donorName: row.donor_name,
        unit: {
          id: row.unit_id,
          code: row.unit_code,
          nameEn: row.unit_name_en,
          nameBn: row.unit_name_bn,
        },
        area: { id: row.area_id, nameEn: row.area_name_en, nameBn: row.area_name_bn },
      },
    };
  }
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

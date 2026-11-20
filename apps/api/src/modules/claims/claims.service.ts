import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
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
} from '@shareplate/common';
import type {
  CancelOrDeclineClaimInput,
  CreateClaimInput,
  MyClaimsQuery,
} from '@shareplate/validations';
import type { PoolClient } from 'pg';
import { generateHandoverCode, hashHandoverCode } from '../../common/utils/handover-code.util';
import { DatabaseService } from '../../database/database.service';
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
}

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
  a.id AS area_id, a.name_en AS area_name_en, a.name_bn AS area_name_bn`;

const CLAIM_FROM = `
  FROM public.claims c
  JOIN public.listings l ON l.id = c.listing_id
  JOIN public.organizations o ON o.id = c.organization_id
  JOIN public.users du ON du.id = l.donor_id
  JOIN public.measurement_units mu ON mu.id = l.unit_id
  JOIN public.areas a ON a.id = l.area_id`;

/** Pending claims first, then accepted, then finished ones. */
const CLAIM_ORDER = `
  CASE c.status WHEN 'claimed' THEN 0 WHEN 'accepted' THEN 1 ELSE 2 END, c.created_at`;

/** Listing statuses whose remaining quantity can still be given back by a cancellation. */
const RESTORABLE_LISTING_STATUSES: ListingStatus[] = ['listed', 'paused', 'fully_claimed'];

@Injectable()
export class ClaimsService {
  constructor(private readonly databaseService: DatabaseService) {}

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
         c.decline_or_cancel_reason, o.name AS organization_name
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

import type { Logger } from '@nestjs/common';
import type { PoolClient } from 'pg';
import type { DatabaseService } from '../../database/database.service';
import type { InAppNotification } from '../listings/listing-notifications';

/**
 * User moderation shared by report resolutions (FR-46) and the admin user console (FR-53):
 * restricting an account stops everything it had open, and its Supabase sessions are revoked.
 */

/** Listing statuses a moderation action can still stop. */
export const ACTIVE_LISTING_STATUSES = ['listed', 'paused', 'fully_claimed'];

/** Indefinite Supabase Auth ban, so a suspended or banned user's refresh tokens stop working. */
const AUTH_BAN_DURATION = '876000h';

export interface CancelledClaim {
  id: string;
  listing_id: string;
  recipient_id: string;
  donor_id: string;
  listing_title: string;
  quantity: number;
  status: 'claimed' | 'accepted';
}

/** Cancels open claims matching `where`, returning what they were. */
export async function cancelOpenClaims(
  client: PoolClient,
  where: string,
  params: unknown[],
  reason: string,
): Promise<CancelledClaim[]> {
  const result = await client.query<CancelledClaim>(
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

/**
 * Cancels an active listing and its open claims, telling the claimants it was removed by
 * moderation (FR-46, FR-54). Returns whether anything was still active to remove.
 */
export async function removeListing(
  client: PoolClient,
  listingId: string,
  notifications: InAppNotification[],
) {
  const listing = await client.query<{ title: string }>(
    `UPDATE public.listings SET status = 'cancelled', updated_at = NOW()
     WHERE id = $1 AND status = ANY($2::public.listing_status[])
     RETURNING title`,
    [listingId, ACTIVE_LISTING_STATUSES],
  );
  if (listing.rows.length === 0) return { listingCancelled: false, cancelledClaims: 0 };

  const claims = await cancelOpenClaims(client, `listing_id = $1`, [listingId], 'listing_removed');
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
 * whose accepted quantities go back to the listings. Notices for the other parties are
 * appended to `notifications`.
 */
export async function restrictUser(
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
    ? await cancelOpenClaims(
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

  const recipientClaims = await cancelOpenClaims(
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

/**
 * Bans (or lifts the ban on) the user in Supabase Auth, so a restricted user's refresh tokens
 * stop working. The API already refuses a restricted account on every request, so a failure
 * here is logged rather than undoing the committed moderation action.
 */
export async function setAuthBan(
  databaseService: DatabaseService,
  userId: string,
  banned: boolean,
  logger: Logger,
) {
  const { error } = await databaseService.supabaseAdmin.auth.admin.updateUserById(userId, {
    ban_duration: banned ? AUTH_BAN_DURATION : 'none',
  });
  if (error) {
    logger.error(
      `Could not ${banned ? 'revoke' : 'restore'} Supabase sessions for ${userId}: ${error.message}`,
    );
  }
}

/** Tells a Donor that an administrator removed their listing, and why (FR-54). */
export function listingRemovedNotice(
  donorId: string,
  listingId: string,
  title: string,
  reason: string | null,
): InAppNotification {
  return {
    userId: donorId,
    eventType: 'moderation_warning',
    titleEn: 'Your listing was removed',
    titleBn: 'আপনার তালিকা সরানো হয়েছে',
    bodyEn: `Shareplate administrators removed "${title}".${reason ? ` Reason: ${reason}` : ''}`,
    bodyBn: `শেয়ারপ্লেট প্রশাসক "${title}" সরিয়েছেন।${reason ? ` কারণ: ${reason}` : ''}`,
    referenceType: 'listing',
    referenceId: listingId,
  };
}

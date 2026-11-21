import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  type AuthenticatedUser,
  type ClaimStatus,
  computeApproxLocation,
  ERROR_CODES,
  LISTING_EDITABLE_STATUSES,
  type ListingStatus,
  MY_LISTING_TAB_STATUSES,
  MY_LISTING_TABS,
  type MyListingTab,
} from '@shareplate/common';
import {
  type CancelListingInput,
  type CreateListingInput,
  type DiscoverListingsQuery,
  getListingTimingIssues,
  type ListingTimes,
  type MyListingsQuery,
  type UpdateListingInput,
} from '@shareplate/validations';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { diffSnapshots, recordAuditLog } from '../audit/audit-log';
import { listingRemovedNotice } from '../moderation/user-moderation';
import { insertNotifications, type InAppNotification } from './listing-notifications';
import { SearchAlertsService } from '../search-alerts/search-alerts.service';
import { ListingPhotosService } from './listing-photos.service';

type Timestamp = string | Date;

export interface ListingRow {
  id: string;
  donor_id: string;
  organization_id: string | null;
  title: string;
  description: string | null;
  category_id: string;
  category_name_en: string;
  category_name_bn: string;
  quantity: number;
  remaining_quantity: number;
  unit_id: string;
  unit_code: string;
  unit_name_en: string;
  unit_name_bn: string;
  dietary_tags: string[];
  allergen_tags: string[];
  allergens: { id: string; slug: string; nameEn: string; nameBn: string }[];
  storage_notes: string;
  prepared_at: Timestamp;
  expires_at: Timestamp;
  pickup_window_start: Timestamp;
  pickup_window_end: Timestamp;
  auto_accept_first_claim: boolean;
  area_id: string;
  area_name_en: string;
  area_name_bn: string;
  approx_lat: number;
  approx_lng: number;
  photos: string[];
  status: ListingStatus;
  template_source_id: string | null;
  recurring_schedule_id: string | null;
  donor_name: string;
  donor_verified: boolean;
  donor_rating_average: number | null;
  donor_rating_count: number;
  donor_completed_handovers: number;
  created_at: Timestamp;
  updated_at: Timestamp;
}

interface PrivateLocationRow {
  exact_address: string;
  lat: number;
  lng: number;
  pickup_instructions: string | null;
  contact_phone: string;
}

interface ClaimAggregateRow {
  accepted_quantity: number;
  pending_claims: number;
  accepted_claims: number;
  completed_claims: number;
}

/** Statuses that let a Recipient see the exact pickup address (FR-17, FR-35). */
const ADDRESS_REVEALING_CLAIM_STATUSES: ClaimStatus[] = ['accepted', 'collected', 'closed'];

const EXPIRY_BATCH_SIZE = 500;

const LISTING_COLUMNS = `
  l.id,
  l.donor_id,
  l.organization_id,
  l.title,
  l.description,
  l.category_id,
  c.name_en AS category_name_en,
  c.name_bn AS category_name_bn,
  l.quantity::float8 AS quantity,
  l.remaining_quantity::float8 AS remaining_quantity,
  l.unit_id,
  mu.code AS unit_code,
  mu.name_en AS unit_name_en,
  mu.name_bn AS unit_name_bn,
  l.dietary_tags,
  l.allergen_tags,
  (
    SELECT COALESCE(
      json_agg(json_build_object('id', t.id, 'slug', t.slug, 'nameEn', t.name_en, 'nameBn', t.name_bn)
        ORDER BY t.name_en),
      '[]'::json
    )
    FROM public.allergen_tags t
    WHERE t.id = ANY(l.allergen_tags)
  ) AS allergens,
  l.storage_notes,
  l.prepared_at,
  l.expires_at,
  l.pickup_window_start,
  l.pickup_window_end,
  l.auto_accept_first_claim,
  l.area_id,
  a.name_en AS area_name_en,
  a.name_bn AS area_name_bn,
  ST_Y(l.approx_location::geometry) AS approx_lat,
  ST_X(l.approx_location::geometry) AS approx_lng,
  l.photos,
  l.status,
  l.template_source_id,
  l.recurring_schedule_id,
  u.name AS donor_name,
  COALESCE(o.verified_badge, FALSE) AS donor_verified,
  ds.average_rating::float8 AS donor_rating_average,
  ds.rating_count AS donor_rating_count,
  ds.completed_handovers AS donor_completed_handovers,
  l.created_at,
  l.updated_at`;

const LISTING_FROM = `
  FROM public.listings l
  JOIN public.food_categories c ON c.id = l.category_id
  JOIN public.measurement_units mu ON mu.id = l.unit_id
  JOIN public.areas a ON a.id = l.area_id
  JOIN public.users u ON u.id = l.donor_id
  LEFT JOIN public.organizations o ON o.id = l.organization_id
  CROSS JOIN LATERAL public.get_public_profile_stats(l.donor_id) ds`;

@Injectable()
export class ListingsService {
  constructor(
    private readonly databaseService: DatabaseService,
    private readonly listingPhotosService: ListingPhotosService,
    private readonly searchAlertsService: SearchAlertsService,
  ) {}

  /**
   * Creates a listing and its private pickup location atomically (FR-14 to FR-17, NFR-22).
   * Only the grid-snapped approximate point is stored on the searchable row.
   */
  async createListing(user: AuthenticatedUser, input: CreateListingInput) {
    this.listingPhotosService.assertOwnedPhotoUrls(user.id, input.photos);
    await this.assertReferenceData(input);
    const approx = computeApproxLocation(input.lat, input.lng);

    const listingId = await this.databaseService.withTransaction(async (client) => {
      if (input.templateSourceId) {
        const source = await client.query(
          `SELECT 1 FROM public.listings WHERE id = $1 AND donor_id = $2`,
          [input.templateSourceId, user.id],
        );
        if (source.rows.length === 0) {
          throw this.validationError('templateSourceId', 'You can only repeat your own listings');
        }
      }

      const org = await client.query<{ id: string }>(
        `SELECT o.id
         FROM public.organization_members m
         JOIN public.organizations o ON o.id = m.organization_id
         WHERE m.user_id = $1 AND o.org_role = 'donor'
         LIMIT 1`,
        [user.id],
      );

      const inserted = await client.query<{ id: string }>(
        `INSERT INTO public.listings (
           donor_id, organization_id, title, description, category_id, quantity,
           remaining_quantity, unit_id, dietary_tags, allergen_tags, storage_notes, prepared_at,
           expires_at, pickup_window_start, pickup_window_end, auto_accept_first_claim, area_id,
           approx_location, photos, safety_confirmed, template_source_id
         )
         VALUES (
           $1, $2, $3, $4, $5, $6, $6, $7, $8::text[], $9::uuid[], $10, $11, $12, $13, $14, $15, $16,
           ST_SetSRID(ST_MakePoint($17, $18), 4326)::geography, $19::text[], TRUE, $20
         )
         RETURNING id`,
        [
          user.id,
          org.rows[0]?.id ?? null,
          input.title,
          input.description || null,
          input.categoryId,
          input.quantity,
          input.unitId,
          unique(input.dietaryTags),
          unique(input.allergenTags),
          input.storageNotes,
          input.preparedAt,
          input.expiresAt,
          input.pickupWindowStart,
          input.pickupWindowEnd,
          input.autoAcceptFirstClaim,
          input.areaId,
          approx.lng,
          approx.lat,
          input.photos,
          input.templateSourceId ?? null,
        ],
      );
      const id = inserted.rows[0]!.id;

      await client.query(
        `INSERT INTO public.listing_private_locations (
           listing_id, exact_address, exact_location, pickup_instructions, contact_phone
         )
         VALUES ($1, $2, ST_SetSRID(ST_MakePoint($3, $4), 4326)::geography, $5, $6)`,
        [id, input.exactAddress, input.lng, input.lat, input.pickupInstructions || null, input.contactPhone],
      );

      return id;
    });

    // After commit, so a slow or failed match never blocks publishing (FR-28)
    void this.searchAlertsService.notifyMatchingAlerts(listingId);
    return this.getListing(user, listingId);
  }

  /**
   * Listing details. Non-listed listings are visible only to the donor, admins and
   * claimants; the exact pickup location only to the donor, admins and Recipients whose
   * claim was accepted (FR-17, FR-35, Sec 8.3).
   */
  async getListing(user: AuthenticatedUser, listingId: string) {
    const row = await this.findListing(listingId);
    if (!row) throw this.listingNotFound();

    const isOwner = row.donor_id === user.id;
    const isAdmin = user.role === 'admin';
    let viewerClaims: { id: string; status: ClaimStatus; quantity: number }[] = [];
    if (!isOwner && !isAdmin) {
      const claims = await this.databaseService.query<{
        id: string;
        status: ClaimStatus;
        quantity: number;
      }>(
        `SELECT id, status, quantity::float8 AS quantity
         FROM public.claims
         WHERE listing_id = $1 AND recipient_id = $2
         ORDER BY created_at DESC`,
        [listingId, user.id],
      );
      viewerClaims = claims.rows;
    }
    const claimStatuses = viewerClaims.map((claim) => claim.status);

    if (row.status !== 'listed' && !isOwner && !isAdmin && claimStatuses.length === 0) {
      throw this.listingNotFound();
    }

    const canSeeExactLocation =
      isOwner ||
      isAdmin ||
      claimStatuses.some((status) => ADDRESS_REVEALING_CLAIM_STATUSES.includes(status));
    const canManage = isOwner || isAdmin;

    const [privateLocation, claims] = await Promise.all([
      canSeeExactLocation ? this.findPrivateLocation(listingId) : Promise.resolve(null),
      canManage ? this.getClaimAggregates(this.databaseService, listingId) : Promise.resolve(null),
    ]);

    return {
      ...this.mapListing(row),
      privateLocation: privateLocation ? this.mapPrivateLocation(privateLocation) : null,
      claimSummary: claims
        ? {
            pendingClaims: claims.pending_claims,
            acceptedClaims: claims.accepted_claims,
            completedClaims: claims.completed_claims,
            acceptedQuantity: claims.accepted_quantity,
          }
        : null,
      viewer: { isOwner, canManage },
      /** The viewing Recipient's latest claim on this listing (FR-24). */
      viewerClaim: viewerClaims[0] ?? null,
    };
  }

  /** The Donor's listings for one "My Listings" tab, with per-tab counts (UI-2, FR-18). */
  async listMyListings(user: AuthenticatedUser, query: MyListingsQuery) {
    const statuses = MY_LISTING_TAB_STATUSES[query.tab];
    const orderBy =
      query.tab === 'active' ? 'l.expires_at ASC' : 'l.created_at DESC';

    const [rows, counts] = await Promise.all([
      this.databaseService.query<
        ListingRow & { pending_claims: number; accepted_claims: number; total_count: number }
      >(
        `SELECT ${LISTING_COLUMNS},
           (SELECT COUNT(*)::int FROM public.claims cl
             WHERE cl.listing_id = l.id AND cl.status = 'claimed') AS pending_claims,
           (SELECT COUNT(*)::int FROM public.claims cl
             WHERE cl.listing_id = l.id AND cl.status = 'accepted') AS accepted_claims,
           COUNT(*) OVER()::int AS total_count
         ${LISTING_FROM}
         WHERE l.donor_id = $1 AND l.status = ANY($2::public.listing_status[])
         ORDER BY ${orderBy}
         LIMIT $3 OFFSET $4`,
        [user.id, statuses, query.limit, (query.page - 1) * query.limit],
      ),
      this.databaseService.query<{ status: ListingStatus; total: number }>(
        `SELECT status, COUNT(*)::int AS total
         FROM public.listings
         WHERE donor_id = $1
         GROUP BY status`,
        [user.id],
      ),
    ]);

    const byStatus = new Map(counts.rows.map((row) => [row.status, row.total]));
    const tabCounts = Object.fromEntries(
      MY_LISTING_TABS.map((tab) => [
        tab,
        MY_LISTING_TAB_STATUSES[tab].reduce((sum, status) => sum + (byStatus.get(status) ?? 0), 0),
      ]),
    ) as Record<MyListingTab, number>;

    const totalItems = rows.rows[0]?.total_count ?? 0;
    return {
      items: rows.rows.map((row) => ({
        ...this.mapListing(row),
        pendingClaims: row.pending_claims,
        acceptedClaims: row.accepted_claims,
      })),
      tabCounts,
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }

  /**
   * Edits a listing that has not been picked up (FR-18). Quantity cannot drop below what is
   * already promised to accepted claims; the remaining quantity and status follow it.
   */
  async updateListing(
    user: AuthenticatedUser,
    listingId: string,
    input: UpdateListingInput,
    ipAddress: string | null,
  ) {
    if (input.photos) {
      // Photos always live under the donor's folder, also when an admin edits the listing
      const owner = await this.databaseService.query<{ donor_id: string }>(
        `SELECT donor_id FROM public.listings WHERE id = $1`,
        [listingId],
      );
      if (!owner.rows[0]) throw this.listingNotFound();
      this.listingPhotosService.assertOwnedPhotoUrls(owner.rows[0].donor_id, input.photos);
    }
    await this.assertReferenceData(input);

    await this.databaseService.withTransaction(async (client) => {
      const current = await this.lockManageableListing(client, user, listingId);
      const claims = await this.getClaimAggregates(client, listingId);
      this.assertNoCompletedClaims(claims);
      // An administrator's edit is audited with the values before and after (FR-54, FR-56)
      const isModeration = user.role === 'admin' && current.donor_id !== user.id;
      const before = isModeration ? await this.auditSnapshot(client, listingId) : null;

      const timingFields = ['preparedAt', 'expiresAt', 'pickupWindowStart', 'pickupWindowEnd'] as const;
      if (timingFields.some((field) => input[field] !== undefined)) {
        const merged: ListingTimes = {
          preparedAt: input.preparedAt ?? current.prepared_at,
          expiresAt: input.expiresAt ?? current.expires_at,
          pickupWindowStart: input.pickupWindowStart ?? current.pickup_window_start,
          pickupWindowEnd: input.pickupWindowEnd ?? current.pickup_window_end,
        };
        const issues = getListingTimingIssues(merged);
        if (issues.length > 0) {
          throw new BadRequestException({
            errorCode: ERROR_CODES.VALIDATION_ERROR,
            message: issues[0]!.message,
            details: groupIssues(issues),
          });
        }
      }

      const sets: string[] = [];
      const params: unknown[] = [listingId];
      const set = (column: string, value: unknown, cast = '') => {
        params.push(value);
        sets.push(`${column} = $${params.length}${cast}`);
      };

      if (input.title !== undefined) set('title', input.title);
      if (input.description !== undefined) set('description', input.description || null);
      if (input.categoryId !== undefined) set('category_id', input.categoryId);
      if (input.unitId !== undefined) set('unit_id', input.unitId);
      if (input.dietaryTags !== undefined) set('dietary_tags', unique(input.dietaryTags), '::text[]');
      if (input.allergenTags !== undefined) set('allergen_tags', unique(input.allergenTags), '::uuid[]');
      if (input.storageNotes !== undefined) set('storage_notes', input.storageNotes);
      if (input.photos !== undefined) set('photos', input.photos, '::text[]');
      if (input.preparedAt !== undefined) set('prepared_at', input.preparedAt);
      if (input.expiresAt !== undefined) set('expires_at', input.expiresAt);
      if (input.pickupWindowStart !== undefined) set('pickup_window_start', input.pickupWindowStart);
      if (input.pickupWindowEnd !== undefined) set('pickup_window_end', input.pickupWindowEnd);
      if (input.autoAcceptFirstClaim !== undefined) set('auto_accept_first_claim', input.autoAcceptFirstClaim);
      if (input.areaId !== undefined) set('area_id', input.areaId);

      if (input.quantity !== undefined) {
        const remaining = round2(input.quantity - claims.accepted_quantity);
        if (remaining < 0) {
          throw new ConflictException({
            errorCode: ERROR_CODES.CONFLICT,
            message: `Quantity cannot be lower than the ${claims.accepted_quantity} already promised to accepted claims`,
            details: {
              quantity: [`Must be at least ${claims.accepted_quantity} (already accepted)`],
            },
          });
        }
        set('quantity', input.quantity);
        set('remaining_quantity', remaining);
        if (current.status === 'fully_claimed' && remaining > 0) set('status', 'listed');
        if (current.status === 'listed' && remaining === 0) set('status', 'fully_claimed');
      }

      if (input.lat !== undefined && input.lng !== undefined) {
        const approx = computeApproxLocation(input.lat, input.lng);
        params.push(approx.lng, approx.lat);
        sets.push(
          `approx_location = ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)::geography`,
        );
      }

      if (sets.length > 0) {
        await client.query(
          `UPDATE public.listings SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $1`,
          params,
        );
      }

      await this.updatePrivateLocation(client, listingId, input);

      if (before) {
        const after = await this.auditSnapshot(client, listingId);
        await recordAuditLog(client, {
          actorId: user.id,
          action: 'listing.update',
          targetType: 'listing',
          targetId: listingId,
          ipAddress,
          metadata: {
            label: current.title,
            fields: Object.keys(input).filter((key) => key !== 'safetyConfirmed'),
            ...diffSnapshots(before, after),
          },
        });
      }
    });

    return this.getListing(user, listingId);
  }

  /** Toggles a listing between `listed` and `paused` (FR-18). */
  async togglePause(user: AuthenticatedUser, listingId: string) {
    await this.databaseService.withTransaction(async (client) => {
      const current = await this.lockManageableListing(client, user, listingId);

      let next: ListingStatus;
      if (current.status === 'listed') {
        next = 'paused';
      } else if (current.status === 'paused') {
        if (new Date(current.expires_at).getTime() <= Date.now()) {
          throw this.listingNotEditable('This listing has passed its expiry time and cannot be resumed');
        }
        next = current.remaining_quantity > 0 ? 'listed' : 'fully_claimed';
      } else {
        throw this.listingNotEditable(
          current.status === 'fully_claimed'
            ? 'A fully claimed listing cannot be paused'
            : `A ${current.status} listing cannot be paused or resumed`,
        );
      }

      await client.query(
        `UPDATE public.listings SET status = $2, updated_at = NOW() WHERE id = $1`,
        [listingId, next],
      );
    });

    return this.getListing(user, listingId);
  }

  /**
   * Cancels a listing that has not been collected and cancels its open claims, notifying the
   * affected Recipients (FR-18, FR-37). Admin cancellations are audited (FR-56).
   */
  async cancelListing(
    user: AuthenticatedUser,
    listingId: string,
    input: CancelListingInput,
    ipAddress: string | null,
  ) {
    const reason = input.reason?.trim() || null;

    await this.databaseService.withTransaction(async (client) => {
      const current = await this.lockManageableListing(client, user, listingId);
      this.assertNoCompletedClaims(await this.getClaimAggregates(client, listingId));

      await client.query(
        `UPDATE public.listings SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [listingId],
      );

      const cancelled = await client.query<{ id: string; recipient_id: string }>(
        `UPDATE public.claims
         SET status = 'cancelled',
             decline_or_cancel_reason = 'listing_cancelled',
             cancelled_at = NOW(),
             updated_at = NOW()
         WHERE listing_id = $1 AND status IN ('claimed', 'accepted')
         RETURNING id, recipient_id`,
        [listingId],
      );

      const reasonSuffixEn = reason ? ` Reason: ${reason}` : '';
      const reasonSuffixBn = reason ? ` কারণ: ${reason}` : '';
      const isModeration = user.role === 'admin' && current.donor_id !== user.id;
      const notifications = cancelled.rows.map<InAppNotification>((claim) => ({
        userId: claim.recipient_id,
        eventType: 'claim_cancelled',
        titleEn: isModeration ? 'Listing removed' : 'Listing cancelled',
        titleBn: isModeration ? 'তালিকা সরানো হয়েছে' : 'তালিকা বাতিল হয়েছে',
        bodyEn: isModeration
          ? `"${current.title}" was removed by Shareplate moderation, so your claim was cancelled.`
          : `"${current.title}" was cancelled by the donor, so your claim was cancelled.${reasonSuffixEn}`,
        bodyBn: isModeration
          ? `শেয়ারপ্লেট মডারেশন "${current.title}" সরিয়েছে, তাই আপনার দাবি বাতিল হয়েছে।`
          : `দাতা "${current.title}" বাতিল করেছেন, তাই আপনার দাবি বাতিল হয়েছে।${reasonSuffixBn}`,
        referenceType: 'claim',
        referenceId: claim.id,
      }));
      if (isModeration) {
        notifications.push(listingRemovedNotice(current.donor_id, listingId, current.title, reason));
        await recordAuditLog(client, {
          actorId: user.id,
          action: 'listing.remove',
          targetType: 'listing',
          targetId: listingId,
          reason,
          ipAddress,
          metadata: {
            label: current.title,
            before: { status: current.status },
            after: { status: 'cancelled' },
            cancelledClaims: cancelled.rows.length,
          },
        });
      }
      await insertNotifications(client, notifications);
    });

    return this.getListing(user, listingId);
  }

  /**
   * Pre-filled payload to post a past listing again (FR-20). Times keep the original
   * offsets from the prepared-at time, starting now; safety must be confirmed afresh.
   */
  async getTemplate(user: AuthenticatedUser, listingId: string) {
    const row = await this.findListing(listingId);
    if (!row) throw this.listingNotFound();
    if (row.donor_id !== user.id) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'You can only repeat your own listings',
      });
    }
    const location = await this.findPrivateLocation(listingId);

    const now = new Date();
    now.setSeconds(0, 0);
    const prepared = new Date(row.prepared_at).getTime();
    const shift = (value: Timestamp) =>
      new Date(now.getTime() + (new Date(value).getTime() - prepared)).toISOString();

    return {
      templateSourceId: row.id,
      title: row.title,
      description: row.description ?? undefined,
      categoryId: row.category_id,
      quantity: row.quantity,
      unitId: row.unit_id,
      dietaryTags: row.dietary_tags,
      allergenTags: row.allergen_tags,
      storageNotes: row.storage_notes,
      photos: row.photos,
      preparedAt: now.toISOString(),
      expiresAt: shift(row.expires_at),
      pickupWindowStart: shift(row.pickup_window_start),
      pickupWindowEnd: shift(row.pickup_window_end),
      autoAcceptFirstClaim: row.auto_accept_first_claim,
      areaId: row.area_id,
      exactAddress: location?.exact_address ?? '',
      lat: location?.lat ?? row.approx_lat,
      lng: location?.lng ?? row.approx_lng,
      pickupInstructions: location?.pickup_instructions ?? undefined,
      contactPhone: location?.contact_phone ?? '',
    };
  }

  /**
   * Available listings: `listed`, not past expiry or the pickup window and with quantity left,
   * filtered by category, dietary tags, allergen exclusions, quantity, distance and pickup
   * time (FR-22, FR-23). Distance uses the approximate point only (FR-17). Served by the
   * partial `status = 'listed'` indexes from 0005 (NFR-02).
   */
  async discoverListings(query: DiscoverListingsQuery) {
    const hasPoint = query.lat !== undefined && query.lng !== undefined;
    const sortByDistance = hasPoint && query.sortBy === 'distance';
    const point = `ST_SetSRID(ST_MakePoint($5::float8, $4::float8), 4326)::geography`;

    const result = await this.databaseService.query<
      ListingRow & { distance_km: number | null; total_count: number }
    >(
      `SELECT ${LISTING_COLUMNS},
         CASE WHEN $4::float8 IS NULL THEN NULL
           ELSE ST_Distance(l.approx_location, ${point}) / 1000 END AS distance_km,
         COUNT(*) OVER()::int AS total_count
       ${LISTING_FROM}
       WHERE l.status = 'listed'
         AND l.expires_at > NOW()
         AND l.remaining_quantity > 0
         AND l.pickup_window_end > NOW()
         AND ($1::uuid IS NULL OR l.category_id = $1)
         AND ($2::text[] IS NULL OR l.dietary_tags @> $2::text[])
         AND ($3::numeric IS NULL OR l.remaining_quantity >= $3)
         AND ($4::float8 IS NULL OR ST_DWithin(l.approx_location, ${point}, $6::float8 * 1000))
         AND ($9::uuid[] IS NULL OR NOT (l.allergen_tags && $9::uuid[]))
         AND ($10::timestamptz IS NULL OR l.pickup_window_start <= $10::timestamptz)
       ORDER BY ${sortByDistance ? 'distance_km ASC,' : ''} l.expires_at ASC
       LIMIT $7 OFFSET $8`,
      [
        query.categoryId ?? null,
        query.dietaryTags?.length ? query.dietaryTags : null,
        query.minQuantity ?? null,
        hasPoint ? query.lat : null,
        hasPoint ? query.lng : null,
        query.radiusKm,
        query.limit,
        (query.page - 1) * query.limit,
        query.excludeAllergens?.length ? query.excludeAllergens : null,
        query.pickupBefore ?? null,
      ],
    );

    const totalItems = result.rows[0]?.total_count ?? 0;
    return {
      items: result.rows.map((row) => {
        const { donorId: _donorId, ...listing } = this.mapListing(row);
        return {
          ...listing,
          distanceKm: row.distance_km === null ? null : Number(Number(row.distance_km).toFixed(2)),
        };
      }),
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.ceil(totalItems / query.limit),
      },
    };
  }

  /**
   * Marks listings past their expiry time `expired`, expires their open claims and notifies
   * donors and Recipients (FR-19, FR-37). Runs in batches; returns the listings expired.
   */
  async processExpiredListings(): Promise<number> {
    let total = 0;

    for (;;) {
      const expiredCount = await this.databaseService.withTransaction(async (client) => {
        const expired = await client.query<{ id: string; donor_id: string; title: string }>(
          `UPDATE public.listings l
           SET status = 'expired', updated_at = NOW()
           WHERE l.id IN (
             SELECT id FROM public.listings
             WHERE status IN ('listed', 'paused') AND expires_at <= NOW()
             ORDER BY expires_at ASC
             LIMIT $1
             FOR UPDATE SKIP LOCKED
           )
           RETURNING l.id, l.donor_id, l.title`,
          [EXPIRY_BATCH_SIZE],
        );
        if (expired.rows.length === 0) return 0;

        const titles = new Map(expired.rows.map((row) => [row.id, row.title]));
        const claims = await client.query<{ id: string; recipient_id: string; listing_id: string }>(
          `UPDATE public.claims
           SET status = 'expired',
               decline_or_cancel_reason = 'listing_expired',
               updated_at = NOW()
           WHERE listing_id = ANY($1::uuid[]) AND status IN ('claimed', 'accepted')
           RETURNING id, recipient_id, listing_id`,
          [expired.rows.map((row) => row.id)],
        );

        await insertNotifications(client, [
          ...expired.rows.map<InAppNotification>((row) => ({
            userId: row.donor_id,
            eventType: 'listing_expired',
            titleEn: 'Listing expired',
            titleBn: 'তালিকার মেয়াদ শেষ',
            bodyEn: `"${row.title}" reached its expiry time and was removed from search.`,
            bodyBn: `"${row.title}" এর মেয়াদ শেষ হয়েছে এবং এটি অনুসন্ধান থেকে সরানো হয়েছে।`,
            referenceType: 'listing',
            referenceId: row.id,
          })),
          ...claims.rows.map<InAppNotification>((claim) => ({
            userId: claim.recipient_id,
            eventType: 'listing_expired',
            titleEn: 'Claim expired',
            titleBn: 'দাবির মেয়াদ শেষ',
            bodyEn: `"${titles.get(claim.listing_id)}" reached its food expiry time, so your claim has expired.`,
            bodyBn: `"${titles.get(claim.listing_id)}" খাবারের মেয়াদ শেষ হওয়ায় আপনার দাবির মেয়াদও শেষ হয়েছে।`,
            referenceType: 'claim',
            referenceId: claim.id,
          })),
        ]);

        return expired.rows.length;
      });

      total += expiredCount;
      if (expiredCount < EXPIRY_BATCH_SIZE) break;
    }

    return total;
  }

  private async findListing(
    listingId: string,
    client: Pick<DatabaseService, 'query'> = this.databaseService,
  ): Promise<ListingRow | null> {
    const result = await client.query<ListingRow>(
      `SELECT ${LISTING_COLUMNS} ${LISTING_FROM} WHERE l.id = $1`,
      [listingId],
    );
    return result.rows[0] ?? null;
  }

  private async findPrivateLocation(listingId: string): Promise<PrivateLocationRow | null> {
    const result = await this.databaseService.query<PrivateLocationRow>(
      `SELECT exact_address,
         ST_Y(exact_location::geometry) AS lat,
         ST_X(exact_location::geometry) AS lng,
         pickup_instructions,
         contact_phone
       FROM public.listing_private_locations
       WHERE listing_id = $1`,
      [listingId],
    );
    return result.rows[0] ?? null;
  }

  private async getClaimAggregates(
    client: Pick<DatabaseService, 'query'>,
    listingId: string,
  ): Promise<ClaimAggregateRow> {
    const result = await client.query<ClaimAggregateRow>(
      `SELECT
         COALESCE(SUM(quantity) FILTER (WHERE status = 'accepted'), 0)::float8 AS accepted_quantity,
         COUNT(*) FILTER (WHERE status = 'claimed')::int AS pending_claims,
         COUNT(*) FILTER (WHERE status = 'accepted')::int AS accepted_claims,
         COUNT(*) FILTER (WHERE status IN ('collected', 'closed'))::int AS completed_claims
       FROM public.claims
       WHERE listing_id = $1`,
      [listingId],
    );
    return (
      result.rows[0] ?? {
        accepted_quantity: 0,
        pending_claims: 0,
        accepted_claims: 0,
        completed_claims: 0,
      }
    );
  }

  /**
   * Locks the listing row for a management action. Claims are accepted under the same lock
   * (Spec 05), so quantity and status checks here cannot race a concurrent acceptance.
   */
  private async lockManageableListing(
    client: PoolClient,
    user: AuthenticatedUser,
    listingId: string,
  ) {
    const result = await client.query<{
      id: string;
      donor_id: string;
      title: string;
      status: ListingStatus;
      remaining_quantity: number;
      prepared_at: Timestamp;
      expires_at: Timestamp;
      pickup_window_start: Timestamp;
      pickup_window_end: Timestamp;
    }>(
      `SELECT id, donor_id, title, status, remaining_quantity::float8 AS remaining_quantity,
         prepared_at, expires_at, pickup_window_start, pickup_window_end
       FROM public.listings
       WHERE id = $1
       FOR UPDATE`,
      [listingId],
    );
    const row = result.rows[0];
    if (!row) throw this.listingNotFound();

    if (row.donor_id !== user.id && user.role !== 'admin') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'You can only manage your own listings',
      });
    }
    if (!(LISTING_EDITABLE_STATUSES as readonly ListingStatus[]).includes(row.status)) {
      throw this.listingNotEditable(`A ${row.status} listing can no longer be changed`);
    }
    return row;
  }

  private assertNoCompletedClaims(claims: ClaimAggregateRow) {
    if (claims.completed_claims > 0) {
      throw this.listingNotEditable(
        'Food from this listing has already been collected, so it can no longer be changed',
      );
    }
  }

  private async updatePrivateLocation(
    client: PoolClient,
    listingId: string,
    input: UpdateListingInput,
  ) {
    const sets: string[] = [];
    const params: unknown[] = [listingId];
    const set = (column: string, value: unknown) => {
      params.push(value);
      sets.push(`${column} = $${params.length}`);
    };

    if (input.exactAddress !== undefined) set('exact_address', input.exactAddress);
    if (input.pickupInstructions !== undefined) {
      set('pickup_instructions', input.pickupInstructions || null);
    }
    if (input.contactPhone !== undefined) set('contact_phone', input.contactPhone);
    if (input.lat !== undefined && input.lng !== undefined) {
      params.push(input.lng, input.lat);
      sets.push(
        `exact_location = ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)::geography`,
      );
    }

    if (sets.length > 0) {
      await client.query(
        `UPDATE public.listing_private_locations SET ${sets.join(', ')} WHERE listing_id = $1`,
        params,
      );
    }
  }

  /** Rejects inactive or unknown categories, units, areas and allergen tags with field errors. */
  private async assertReferenceData(input: {
    categoryId?: string;
    unitId?: string;
    areaId?: string;
    allergenTags?: string[];
  }) {
    const allergens = unique(input.allergenTags ?? []);
    const result = await this.databaseService.query<{
      category_ok: boolean;
      unit_ok: boolean;
      area_ok: boolean;
      allergen_count: number;
    }>(
      `SELECT
         ($1::uuid IS NULL OR EXISTS (
           SELECT 1 FROM public.food_categories WHERE id = $1 AND is_active)) AS category_ok,
         ($2::uuid IS NULL OR EXISTS (
           SELECT 1 FROM public.measurement_units WHERE id = $2 AND is_active)) AS unit_ok,
         ($3::uuid IS NULL OR EXISTS (
           SELECT 1 FROM public.areas WHERE id = $3 AND is_active)) AS area_ok,
         (SELECT COUNT(*)::int FROM public.allergen_tags
           WHERE id = ANY($4::uuid[]) AND is_active) AS allergen_count`,
      [input.categoryId ?? null, input.unitId ?? null, input.areaId ?? null, allergens],
    );
    const check = result.rows[0];
    const details: Record<string, string[]> = {};
    if (!check?.category_ok) details.categoryId = ['Choose an available food category'];
    if (!check?.unit_ok) details.unitId = ['Choose an available unit'];
    if (!check?.area_ok) details.areaId = ['Choose an available area'];
    if ((check?.allergen_count ?? 0) !== allergens.length) {
      details.allergenTags = ['One or more allergen tags are not available'];
    }
    if (Object.keys(details).length > 0) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Validation failed',
        details,
      });
    }
  }

  /** The listing's editable fields, for an audit entry's before/after diff (FR-56). */
  private async auditSnapshot(client: PoolClient, listingId: string) {
    const result = await client.query<Record<string, unknown>>(
      `SELECT title, description, category_id, unit_id, quantity::float8 AS quantity,
         remaining_quantity::float8 AS remaining_quantity, dietary_tags, allergen_tags,
         storage_notes, photos, prepared_at, expires_at, pickup_window_start, pickup_window_end,
         auto_accept_first_claim, area_id, status
       FROM public.listings
       WHERE id = $1`,
      [listingId],
    );
    return result.rows[0] ?? {};
  }

  private validationError(field: string, message: string) {
    return new BadRequestException({
      errorCode: ERROR_CODES.VALIDATION_ERROR,
      message,
      details: { [field]: [message] },
    });
  }

  private listingNotEditable(message: string) {
    return new ConflictException({ errorCode: ERROR_CODES.LISTING_NOT_EDITABLE, message });
  }

  private listingNotFound() {
    return new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'Listing not found' });
  }

  private mapListing(row: ListingRow) {
    return {
      id: row.id,
      donorId: row.donor_id,
      donorName: row.donor_name,
      donorVerified: row.donor_verified,
      /** Shown on listing cards and details (FR-47). */
      donorStats: {
        averageRating: row.donor_rating_average ?? null,
        ratingCount: row.donor_rating_count ?? 0,
        completedHandovers: row.donor_completed_handovers ?? 0,
      },
      title: row.title,
      description: row.description,
      category: { id: row.category_id, nameEn: row.category_name_en, nameBn: row.category_name_bn },
      quantity: row.quantity,
      remainingQuantity: row.remaining_quantity,
      unit: {
        id: row.unit_id,
        code: row.unit_code,
        nameEn: row.unit_name_en,
        nameBn: row.unit_name_bn,
      },
      dietaryTags: row.dietary_tags,
      allergens: row.allergens,
      storageNotes: row.storage_notes,
      preparedAt: row.prepared_at,
      expiresAt: row.expires_at,
      pickupWindowStart: row.pickup_window_start,
      pickupWindowEnd: row.pickup_window_end,
      autoAcceptFirstClaim: row.auto_accept_first_claim,
      area: { id: row.area_id, nameEn: row.area_name_en, nameBn: row.area_name_bn },
      approxLocation: { lat: row.approx_lat, lng: row.approx_lng },
      photos: row.photos,
      status: row.status,
      templateSourceId: row.template_source_id,
      recurringScheduleId: row.recurring_schedule_id,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }

  private mapPrivateLocation(row: PrivateLocationRow) {
    return {
      exactAddress: row.exact_address,
      lat: row.lat,
      lng: row.lng,
      pickupInstructions: row.pickup_instructions,
      contactPhone: row.contact_phone,
    };
  }
}

function unique<T>(values: T[]): T[] {
  return [...new Set(values)];
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function groupIssues(issues: { path: string; message: string }[]): Record<string, string[]> {
  return issues.reduce<Record<string, string[]>>((acc, issue) => {
    (acc[issue.path] ??= []).push(issue.message);
    return acc;
  }, {});
}

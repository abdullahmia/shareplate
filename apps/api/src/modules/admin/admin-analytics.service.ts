import { Injectable, NotFoundException } from '@nestjs/common';
import {
  ADMIN_ANALYTICS_DAILY_MAX_DAYS,
  ADMIN_ANALYTICS_DEFAULT_DAYS,
  ERROR_CODES,
  IMPACT_TIMEZONE,
  TIME_TO_CLAIM_TARGET_MINUTES,
} from '@shareplate/common';
import type { AdminAnalyticsQuery } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

const DAY_MS = 86_400_000;

interface TotalsRow {
  total_listings: number;
  expired_listings: number;
  listings_completed: number;
  listings_claimed: number;
  avg_time_to_claim: number | null;
  claimed_within_target: number;
  total_claims: number;
  completed_handovers: number;
  total_meals: number;
  total_kg: number;
  active_donors: number;
  active_recipients: number;
  active_users: number;
  pending_verifications: number;
  open_reports: number;
  priority_reports: number;
  area_name: string | null;
  area_exists: boolean;
}

/** Today's calendar date in Dhaka, `YYYY-MM-DD`. */
export function dhakaDate(at: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IMPACT_TIMEZONE }).format(at);
}

function shiftDate(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

const round1 = (value: number) => Math.round(value * 10) / 10;
const pct = (part: number, whole: number) => (whole > 0 ? round1((part / whole) * 100) : 0);

/**
 * Platform health for administrators (FR-55). Listing figures follow the listings posted in
 * the period (a cohort), so completion rate and time-to-claim describe the same listings:
 * - completion rate: the share of those listings with at least one completed handover;
 * - time-to-claim: minutes from posting to the first claim, for those that were claimed,
 *   against the 30-minute target in SRS Sec 1.3.
 * Claims, handovers and meals count what happened within the period.
 */
@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getAnalytics(query: AdminAnalyticsQuery) {
    const to = query.to ?? dhakaDate();
    const from = query.from ?? shiftDate(to, -(ADMIN_ANALYTICS_DEFAULT_DAYS - 1));
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS + 1;
    const bucket = days <= ADMIN_ANALYTICS_DAILY_MAX_DAYS ? 'day' : 'week';
    const areaId = query.areaId ?? null;

    // $1 from, $2 to, $3 time zone, $4 area
    const windowSql = `
      bounds AS (
        SELECT ($1::date::timestamp AT TIME ZONE $3) AS start_at,
               (($2::date + 1)::timestamp AT TIME ZONE $3) AS end_at
      ),
      window_listings AS (
        SELECT l.id, l.donor_id, l.status, l.created_at
        FROM public.listings l, bounds b
        WHERE l.created_at >= b.start_at AND l.created_at < b.end_at
          AND ($4::uuid IS NULL OR l.area_id = $4)
      ),
      window_claims AS (
        SELECT c.id, c.recipient_id, c.created_at
        FROM public.claims c
        JOIN public.listings l ON l.id = c.listing_id, bounds b
        WHERE c.created_at >= b.start_at AND c.created_at < b.end_at
          AND ($4::uuid IS NULL OR l.area_id = $4)
      ),
      window_handovers AS (
        SELECT h.completed_at, h.estimated_meals, h.estimated_kg
        FROM public.handover_ledger h, bounds b
        WHERE h.completed_at >= b.start_at AND h.completed_at < b.end_at
          AND ($4::uuid IS NULL OR h.area_id = $4)
      )`;

    const [totals, series] = await Promise.all([
      this.databaseService.query<TotalsRow>(
        `WITH ${windowSql},
         first_claims AS (
           SELECT wl.id, wl.created_at, MIN(c.created_at) AS first_claim_at
           FROM window_listings wl
           JOIN public.claims c ON c.listing_id = wl.id
           GROUP BY wl.id, wl.created_at
         )
         SELECT
           (SELECT COUNT(*)::int FROM window_listings) AS total_listings,
           (SELECT COUNT(*)::int FROM window_listings WHERE status = 'expired') AS expired_listings,
           (SELECT COUNT(*)::int FROM window_listings wl
             WHERE EXISTS (SELECT 1 FROM public.handover_ledger h WHERE h.listing_id = wl.id))
             AS listings_completed,
           (SELECT COUNT(*)::int FROM first_claims) AS listings_claimed,
           (SELECT AVG(EXTRACT(EPOCH FROM (first_claim_at - created_at)) / 60)::float8
             FROM first_claims) AS avg_time_to_claim,
           (SELECT COUNT(*)::int FROM first_claims
             WHERE first_claim_at - created_at <= make_interval(mins => $5)) AS claimed_within_target,
           (SELECT COUNT(*)::int FROM window_claims) AS total_claims,
           (SELECT COUNT(*)::int FROM window_handovers) AS completed_handovers,
           (SELECT COALESCE(SUM(estimated_meals), 0)::float8 FROM window_handovers) AS total_meals,
           (SELECT COALESCE(SUM(estimated_kg), 0)::float8 FROM window_handovers) AS total_kg,
           (SELECT COUNT(DISTINCT donor_id)::int FROM window_listings) AS active_donors,
           (SELECT COUNT(DISTINCT recipient_id)::int FROM window_claims) AS active_recipients,
           (SELECT COUNT(*)::int FROM (
             SELECT donor_id AS user_id FROM window_listings
             UNION SELECT recipient_id FROM window_claims
           ) active) AS active_users,
           (SELECT COUNT(*)::int FROM public.organizations
             WHERE verification_status = 'pending') AS pending_verifications,
           (SELECT COUNT(*)::int FROM public.reports
             WHERE status IN ('open', 'under_review')) AS open_reports,
           (SELECT COUNT(*)::int FROM public.reports
             WHERE status IN ('open', 'under_review') AND category = 'food_safety_or_quality')
             AS priority_reports,
           (SELECT name_en FROM public.areas WHERE id = $4) AS area_name,
           ($4::uuid IS NULL OR EXISTS (SELECT 1 FROM public.areas WHERE id = $4)) AS area_exists`,
        [from, to, IMPACT_TIMEZONE, areaId, TIME_TO_CLAIM_TARGET_MINUTES],
      ),
      this.databaseService.query<{
        period: string;
        listings: number;
        claims: number;
        completed_handovers: number;
        meals: number;
      }>(
        // Buckets are Dhaka calendar days, or ISO weeks (starting Monday) for long ranges
        `WITH ${windowSql},
         buckets AS (
           SELECT generate_series(
             date_trunc($5, $1::date::timestamp),
             $2::date::timestamp,
             ('1 ' || $5)::interval
           )::date AS period
         ),
         listing_counts AS (
           SELECT date_trunc($5, created_at AT TIME ZONE $3)::date AS period, COUNT(*)::int AS n
           FROM window_listings GROUP BY 1
         ),
         claim_counts AS (
           SELECT date_trunc($5, created_at AT TIME ZONE $3)::date AS period, COUNT(*)::int AS n
           FROM window_claims GROUP BY 1
         ),
         handover_counts AS (
           SELECT date_trunc($5, completed_at AT TIME ZONE $3)::date AS period,
             COUNT(*)::int AS n, SUM(estimated_meals)::float8 AS meals
           FROM window_handovers GROUP BY 1
         )
         SELECT to_char(b.period, 'YYYY-MM-DD') AS period,
           COALESCE(lc.n, 0) AS listings, COALESCE(cc.n, 0) AS claims,
           COALESCE(hc.n, 0) AS completed_handovers, COALESCE(hc.meals, 0)::float8 AS meals
         FROM buckets b
         LEFT JOIN listing_counts lc ON lc.period = b.period
         LEFT JOIN claim_counts cc ON cc.period = b.period
         LEFT JOIN handover_counts hc ON hc.period = b.period
         ORDER BY b.period`,
        [from, to, IMPACT_TIMEZONE, areaId, bucket],
      ),
    ]);

    const row = totals.rows[0]!;
    if (!row.area_exists) {
      throw new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'Area not found' });
    }

    return {
      range: { from, to, areaId, areaName: row.area_name, bucket },
      totalListings: row.total_listings,
      totalClaims: row.total_claims,
      completedHandovers: row.completed_handovers,
      expiredListings: row.expired_listings,
      completionRatePct: pct(row.listings_completed, row.total_listings),
      listingsClaimed: row.listings_claimed,
      avgTimeToClaimMinutes: row.avg_time_to_claim === null ? null : round1(row.avg_time_to_claim),
      timeToClaimTargetMinutes: TIME_TO_CLAIM_TARGET_MINUTES,
      claimedWithinTargetPct: pct(row.claimed_within_target, row.listings_claimed),
      activeDonors: row.active_donors,
      activeRecipients: row.active_recipients,
      activeUsers: row.active_users,
      totalMealsShared: Math.round(row.total_meals * 100) / 100,
      totalKgSaved: Math.round(row.total_kg * 100) / 100,
      series: series.rows.map((point) => ({
        period: point.period,
        listings: point.listings,
        claims: point.claims,
        completedHandovers: point.completed_handovers,
        meals: Math.round(point.meals * 100) / 100,
      })),
      queues: {
        pendingVerifications: row.pending_verifications,
        openReports: row.open_reports,
        priorityReports: row.priority_reports,
      },
    };
  }
}

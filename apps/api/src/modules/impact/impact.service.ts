import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  type AuthenticatedUser,
  calculateImpactMetrics,
  ERROR_CODES,
  IMPACT_DEFAULT_CHART_MONTHS,
  IMPACT_TIMEZONE,
  PUBLIC_IMPACT_CACHE_TTL_SECONDS,
} from '@shareplate/common';
import type { ImpactQuery, ImpactReceiptQuery } from '@shareplate/validations';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { renderDonationSummaryPdf } from './donation-summary.pdf';

export interface RecordedHandover {
  estimatedMeals: number;
  estimatedKg: number;
}

export interface PublicImpactStats {
  totalMealsShared: number;
  totalKgSaved: number;
  totalHandovers: number;
  activeRecipientOrgs: number;
}

interface LedgerSourceRow {
  claim_id: string;
  listing_id: string;
  donor_id: string;
  donor_org_id: string | null;
  recipient_id: string;
  recipient_org_id: string | null;
  category_id: string;
  area_id: string;
  quantity: string;
  unit_id: string;
  meals_per_unit: string;
  kg_per_unit: string;
}

interface HistoryRow {
  id: string;
  claim_id: string;
  listing_id: string;
  completed_at: Date;
  listing_title: string;
  category_en: string;
  category_bn: string;
  quantity: number;
  unit_code: string;
  unit_en: string;
  unit_bn: string;
  estimated_meals: number;
  estimated_kg: number;
  counterparty_id: string | null;
  counterparty_name: string | null;
  counterparty_org_name: string | null;
  counterparty_registration: string | null;
  total_count?: number;
}

type ImpactParty = 'donor' | 'recipient';

export interface ImpactHistoryItem {
  id: string;
  claimId: string;
  listingId: string;
  completedAt: Date;
  listingTitle: string;
  category: { nameEn: string; nameBn: string };
  quantity: number;
  unit: { code: string; nameEn: string; nameBn: string };
  estimatedMeals: number;
  estimatedKg: number;
  counterparty: { userId: string | null; name: string; registrationNumber: string | null };
}

/** Months covered by the personal chart at most, whatever range is chosen. */
const MAX_CHART_MONTHS = 36;

/**
 * Inclusive Dhaka-time date range on `h.completed_at`; `$from` / `$to` are the positions of
 * the `YYYY-MM-DD` (or NULL) parameters and `$tz` the time zone.
 */
const rangeFilter = (from: string, to: string, tz: string) => `
  (${from}::date IS NULL OR h.completed_at >= (${from}::date::timestamp AT TIME ZONE ${tz}))
  AND (${to}::date IS NULL OR h.completed_at < ((${to}::date + 1)::timestamp AT TIME ZONE ${tz}))`;

/** The column holding the viewer, chosen from a fixed set (never from input). */
const PARTY_COLUMN: Record<ImpactParty, string> = {
  donor: 'h.donor_id',
  recipient: 'h.recipient_id',
};

/**
 * The other side of each handover: Donors see the Recipient organization, Recipients see the
 * Donor's business (or the Donor's name when they post as an individual).
 */
const COUNTERPARTY_COLUMNS: Record<ImpactParty, string> = {
  donor: `h.recipient_id AS counterparty_id, ru.name AS counterparty_name,
    ro.name AS counterparty_org_name, ro.registration_number AS counterparty_registration`,
  recipient: `h.donor_id AS counterparty_id, du.name AS counterparty_name,
    dorg.name AS counterparty_org_name, dorg.registration_number AS counterparty_registration`,
};

const HISTORY_FROM = `
  FROM public.handover_ledger h
  JOIN public.listings l ON l.id = h.listing_id
  JOIN public.food_categories fc ON fc.id = h.category_id
  JOIN public.measurement_units mu ON mu.id = h.unit_id
  LEFT JOIN public.users du ON du.id = h.donor_id
  LEFT JOIN public.organizations dorg ON dorg.id = h.donor_org_id
  LEFT JOIN public.users ru ON ru.id = h.recipient_id
  LEFT JOIN public.organizations ro ON ro.id = h.recipient_org_id`;

const historyColumns = (party: ImpactParty) => `
  h.id, h.claim_id, h.listing_id, h.completed_at, l.title AS listing_title,
  fc.name_en AS category_en, fc.name_bn AS category_bn,
  h.quantity::float8 AS quantity, mu.code AS unit_code, mu.name_en AS unit_en, mu.name_bn AS unit_bn,
  h.estimated_meals::float8 AS estimated_meals, h.estimated_kg::float8 AS estimated_kg,
  ${COUNTERPARTY_COLUMNS[party]}`;

@Injectable()
export class ImpactService {
  private publicStatsCache: { value: PublicImpactStats; expiresAt: number } | null = null;

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Writes the immutable ledger row for a completed handover (FR-48) inside the caller's
   * confirm-handover transaction. The quantity is converted with the unit's rates as they are
   * now (FR-50): an admin's later rate change applies to new handovers only, and the recorded
   * values never change (the table rejects updates to them).
   */
  async recordCompletedHandover(
    client: Pick<PoolClient, 'query'>,
    claimId: string,
  ): Promise<RecordedHandover> {
    const source = await client.query<LedgerSourceRow>(
      `SELECT c.id AS claim_id, l.id AS listing_id, l.donor_id,
         (SELECT o.id FROM public.organizations o
          WHERE o.owner_user_id = l.donor_id AND o.org_role = 'donor'
          ORDER BY o.created_at
          LIMIT 1) AS donor_org_id,
         c.recipient_id, c.organization_id AS recipient_org_id, l.category_id, l.area_id,
         c.quantity::text AS quantity, l.unit_id,
         mu.meals_per_unit::text AS meals_per_unit, mu.kg_per_unit::text AS kg_per_unit
       FROM public.claims c
       JOIN public.listings l ON l.id = c.listing_id
       JOIN public.measurement_units mu ON mu.id = l.unit_id
       WHERE c.id = $1`,
      [claimId],
    );
    const row = source.rows[0];
    if (!row) throw new Error(`Cannot record impact: claim ${claimId} not found`);

    const impact = calculateImpactMetrics(row.quantity, row.meals_per_unit, row.kg_per_unit);
    await client.query(
      `INSERT INTO public.handover_ledger (
         claim_id, listing_id, donor_id, donor_org_id, recipient_id, recipient_org_id,
         category_id, area_id, quantity, unit_id, estimated_meals, estimated_kg
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        row.claim_id,
        row.listing_id,
        row.donor_id,
        row.donor_org_id,
        row.recipient_id,
        row.recipient_org_id,
        row.category_id,
        row.area_id,
        row.quantity,
        row.unit_id,
        impact.estimatedMeals,
        impact.estimatedKg,
      ],
    );
    return impact;
  }

  /**
   * Platform-wide totals for the home page (FR-52), cached in memory for five minutes. Only
   * aggregates leave `get_public_impact_stats()`; no ledger row or person is exposed.
   */
  async getPublicStats(): Promise<PublicImpactStats> {
    const now = Date.now();
    if (this.publicStatsCache && this.publicStatsCache.expiresAt > now) {
      return this.publicStatsCache.value;
    }
    const result = await this.databaseService.query<{
      total_meals_shared: number;
      total_kg_saved: number;
      total_handovers_completed: number;
      verified_organizations_count: number;
    }>(
      `SELECT total_meals_shared::float8 AS total_meals_shared,
         total_kg_saved::float8 AS total_kg_saved,
         total_handovers_completed, verified_organizations_count
       FROM public.get_public_impact_stats()`,
    );
    const row = result.rows[0];
    const value: PublicImpactStats = {
      totalMealsShared: row?.total_meals_shared ?? 0,
      totalKgSaved: row?.total_kg_saved ?? 0,
      totalHandovers: row?.total_handovers_completed ?? 0,
      activeRecipientOrgs: row?.verified_organizations_count ?? 0,
    };
    this.publicStatsCache = { value, expiresAt: now + PUBLIC_IMPACT_CACHE_TTL_SECONDS * 1000 };
    return value;
  }

  /**
   * The viewer's own impact (FR-48, FR-49): totals and history for the chosen Dhaka-time date
   * range (all time by default), and meals per month for the chart.
   */
  async getMyStats(user: AuthenticatedUser, query: ImpactQuery) {
    const party = this.partyOf(user);
    const column = PARTY_COLUMN[party];
    const from = query.from ?? null;
    const to = query.to ?? null;

    const [totals, monthly, history] = await Promise.all([
      this.databaseService.query<{ meals: number; kg: number; handovers: number }>(
        `SELECT COALESCE(SUM(h.estimated_meals), 0)::float8 AS meals,
           COALESCE(SUM(h.estimated_kg), 0)::float8 AS kg,
           COUNT(*)::int AS handovers
         FROM public.handover_ledger h
         WHERE ${column} = $1 AND ${rangeFilter('$3', '$4', '$2')}`,
        [user.id, IMPACT_TIMEZONE, from, to],
      ),
      this.databaseService.query<{ month: string; meals: number; kg: number; handovers: number }>(
        // The chart ends at the range's last month (this month by default) and starts at its
        // first month, or 12 months back, never more than MAX_CHART_MONTHS
        `WITH last_month AS (
           SELECT date_trunc('month', COALESCE($4::date, (NOW() AT TIME ZONE $2)::date))::date AS m
         ),
         first_month AS (
           SELECT GREATEST(
             date_trunc('month', COALESCE($3::date, m - make_interval(months => $5 - 1)))::date,
             (m - make_interval(months => $6 - 1))::date
           ) AS m
           FROM last_month
         ),
         months AS (
           SELECT generate_series(f.m, l.m, INTERVAL '1 month')::date AS month
           FROM first_month f, last_month l
         )
         SELECT to_char(months.month, 'YYYY-MM') AS month,
           COALESCE(SUM(h.estimated_meals), 0)::float8 AS meals,
           COALESCE(SUM(h.estimated_kg), 0)::float8 AS kg,
           COUNT(h.id)::int AS handovers
         FROM months
         LEFT JOIN public.handover_ledger h
           ON ${column} = $1
           AND h.completed_at >= (months.month::timestamp AT TIME ZONE $2)
           AND h.completed_at < ((months.month + INTERVAL '1 month')::timestamp AT TIME ZONE $2)
           AND ${rangeFilter('$3', '$4', '$2')}
         GROUP BY months.month
         ORDER BY months.month`,
        [user.id, IMPACT_TIMEZONE, from, to, IMPACT_DEFAULT_CHART_MONTHS, MAX_CHART_MONTHS],
      ),
      this.databaseService.query<HistoryRow>(
        `SELECT ${historyColumns(party)}, COUNT(*) OVER()::int AS total_count
         ${HISTORY_FROM}
         WHERE ${column} = $1 AND ${rangeFilter('$3', '$4', '$2')}
         ORDER BY h.completed_at DESC, h.id
         LIMIT $5 OFFSET $6`,
        [user.id, IMPACT_TIMEZONE, from, to, query.limit, (query.page - 1) * query.limit],
      ),
    ]);

    const total = totals.rows[0];
    const totalItems = history.rows[0]?.total_count ?? 0;
    return {
      role: party,
      range: { from, to },
      totalMeals: total?.meals ?? 0,
      totalKg: total?.kg ?? 0,
      totalHandovers: total?.handovers ?? 0,
      monthly: monthly.rows,
      history: {
        items: history.rows.map((row) => this.mapHistory(row)),
        meta: {
          page: query.page,
          limit: query.limit,
          totalItems,
          totalPages: Math.ceil(totalItems / query.limit),
        },
      },
    };
  }

  /**
   * A Donor's donation summary for a period as a PDF (FR-51): each code-confirmed handover with
   * the Recipient organization, its registration number, quantity and estimated meals.
   */
  async getDonationSummaryPdf(user: AuthenticatedUser, query: ImpactReceiptQuery) {
    if (user.role !== 'donor') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Only Donors can download a donation summary',
      });
    }

    const [donor, rows] = await Promise.all([
      this.databaseService.query<{
        name: string;
        org_name: string | null;
        registration_number: string | null;
      }>(
        `SELECT u.name, o.name AS org_name, o.registration_number
         FROM public.users u
         LEFT JOIN LATERAL (
           SELECT name, registration_number FROM public.organizations
           WHERE owner_user_id = u.id AND org_role = 'donor'
           ORDER BY created_at
           LIMIT 1
         ) o ON TRUE
         WHERE u.id = $1`,
        [user.id],
      ),
      this.databaseService.query<HistoryRow>(
        `SELECT ${historyColumns('donor')}
         ${HISTORY_FROM}
         WHERE h.donor_id = $1 AND ${rangeFilter('$3', '$4', '$2')}
         ORDER BY h.completed_at, h.id`,
        [user.id, IMPACT_TIMEZONE, query.from, query.to],
      ),
    ]);

    const items = rows.rows.map((row) => this.mapHistory(row));
    const pdf = await renderDonationSummaryPdf({
      donorName: donor.rows[0]?.name ?? user.name,
      donorOrganization: donor.rows[0]?.org_name ?? null,
      donorRegistration: donor.rows[0]?.registration_number ?? null,
      from: query.from,
      to: query.to,
      timeZone: IMPACT_TIMEZONE,
      generatedAt: new Date(),
      handovers: items,
    });
    return { pdf, filename: `shareplate-donation-summary-${query.from}-to-${query.to}.pdf` };
  }

  private partyOf(user: AuthenticatedUser): ImpactParty {
    if (user.role === 'donor' || user.role === 'recipient') return user.role;
    throw new ForbiddenException({
      errorCode: ERROR_CODES.FORBIDDEN,
      message: 'Impact history is available to Donors and Recipients',
    });
  }

  private mapHistory(row: HistoryRow): ImpactHistoryItem {
    return {
      id: row.id,
      claimId: row.claim_id,
      listingId: row.listing_id,
      completedAt: row.completed_at,
      listingTitle: row.listing_title,
      category: { nameEn: row.category_en, nameBn: row.category_bn },
      quantity: row.quantity,
      unit: { code: row.unit_code, nameEn: row.unit_en, nameBn: row.unit_bn },
      estimatedMeals: row.estimated_meals,
      estimatedKg: row.estimated_kg,
      counterparty: {
        userId: row.counterparty_id,
        name: row.counterparty_org_name ?? row.counterparty_name ?? 'Deleted account',
        registrationNumber: row.counterparty_registration,
      },
    };
  }
}


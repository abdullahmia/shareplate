import { Injectable } from '@nestjs/common';
import type { ListingStatus } from '@shareplate/common';
import type { AdminListingsQuery } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

type Timestamp = string | Date;

interface AdminListingRow {
  id: string;
  title: string;
  status: ListingStatus;
  donor_id: string;
  donor_name: string;
  donor_status: string;
  donor_org_name: string | null;
  category_name_en: string;
  area_id: string;
  area_name_en: string;
  quantity: number;
  remaining_quantity: number;
  unit_name_en: string;
  expires_at: Timestamp;
  created_at: Timestamp;
  open_claims: number;
  completed_claims: number;
  open_reports: number;
  total_count: number;
}

const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

/**
 * Listing moderation (FR-54): every listing in any status and area, searchable by title or
 * Donor. Editing and removal go through `ListingsService`, which audits admin changes.
 */
@Injectable()
export class AdminListingsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async listListings(query: AdminListingsQuery) {
    const result = await this.databaseService.query<AdminListingRow>(
      `SELECT l.id, l.title, l.status, l.donor_id, u.name AS donor_name, u.status AS donor_status,
         o.name AS donor_org_name, fc.name_en AS category_name_en, l.area_id,
         a.name_en AS area_name_en, l.quantity::float8 AS quantity,
         l.remaining_quantity::float8 AS remaining_quantity, mu.name_en AS unit_name_en,
         l.expires_at, l.created_at,
         (SELECT COUNT(*)::int FROM public.claims c
           WHERE c.listing_id = l.id AND c.status IN ('claimed', 'accepted')) AS open_claims,
         (SELECT COUNT(*)::int FROM public.claims c
           WHERE c.listing_id = l.id AND c.status IN ('collected', 'closed')) AS completed_claims,
         (SELECT COUNT(*)::int FROM public.reports r
           WHERE r.target_listing_id = l.id AND r.status IN ('open', 'under_review')) AS open_reports,
         COUNT(*) OVER()::int AS total_count
       FROM public.listings l
       JOIN public.users u ON u.id = l.donor_id
       JOIN public.food_categories fc ON fc.id = l.category_id
       JOIN public.areas a ON a.id = l.area_id
       JOIN public.measurement_units mu ON mu.id = l.unit_id
       LEFT JOIN LATERAL (
         SELECT name FROM public.organizations WHERE owner_user_id = l.donor_id
         ORDER BY verified_badge DESC, created_at LIMIT 1
       ) o ON TRUE
       WHERE ($1::text IS NULL OR l.title ILIKE $1 OR u.name ILIKE $1 OR o.name ILIKE $1)
         AND ($2::public.listing_status IS NULL OR l.status = $2)
         AND ($3::uuid IS NULL OR l.area_id = $3)
         AND ($4::uuid IS NULL OR l.category_id = $4)
       ORDER BY l.created_at DESC, l.id
       LIMIT $5 OFFSET $6`,
      [
        query.q ? likePattern(query.q) : null,
        query.status ?? null,
        query.areaId ?? null,
        query.categoryId ?? null,
        query.limit,
        (query.page - 1) * query.limit,
      ],
    );

    const totalItems = result.rows[0]?.total_count ?? 0;
    return {
      items: result.rows.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status,
        donor: {
          id: row.donor_id,
          name: row.donor_org_name ?? row.donor_name,
          status: row.donor_status,
        },
        categoryName: row.category_name_en,
        area: { id: row.area_id, nameEn: row.area_name_en },
        quantity: row.quantity,
        remainingQuantity: row.remaining_quantity,
        unitName: row.unit_name_en,
        expiresAt: new Date(row.expires_at).toISOString(),
        createdAt: new Date(row.created_at).toISOString(),
        openClaims: row.open_claims,
        completedClaims: row.completed_claims,
        openReports: row.open_reports,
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

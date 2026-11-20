import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import {
  type AuthenticatedUser,
  type DietaryTag,
  ERROR_CODES,
  MAX_SEARCH_ALERTS_PER_RECIPIENT,
} from '@shareplate/common';
import type { CreateSearchAlertInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

interface SearchAlertRow {
  id: string;
  name: string;
  category_ids: string[];
  dietary_tags: DietaryTag[];
  min_quantity: number | null;
  max_distance_km: number;
  lat: number | null;
  lng: number | null;
  is_active: boolean;
  created_at: string | Date;
}

const ALERT_COLUMNS = `
  id, name, category_ids, dietary_tags, min_quantity::float8 AS min_quantity,
  max_distance_km::float8 AS max_distance_km,
  ST_Y(center_location::geometry) AS lat, ST_X(center_location::geometry) AS lng,
  is_active, created_at`;

/**
 * Saved search alerts (FR-28): Recipients are notified in-app when a newly published listing
 * matches. Email/SMS delivery follows the notification preferences from Spec 07.
 */
@Injectable()
export class SearchAlertsService {
  private readonly logger = new Logger(SearchAlertsService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async listAlerts(user: AuthenticatedUser) {
    const result = await this.databaseService.query<SearchAlertRow>(
      `SELECT ${ALERT_COLUMNS}
       FROM public.saved_search_alerts
       WHERE recipient_id = $1
       ORDER BY created_at DESC`,
      [user.id],
    );
    return result.rows.map((row) => this.mapAlert(row));
  }

  async createAlert(user: AuthenticatedUser, input: CreateSearchAlertInput) {
    const hasCenter = input.lat !== undefined && input.lng !== undefined;
    const inserted = await this.databaseService.query<SearchAlertRow>(
      `INSERT INTO public.saved_search_alerts (
         recipient_id, name, category_ids, dietary_tags, min_quantity, max_distance_km,
         center_location
       )
       SELECT $1, $2, $3::uuid[], $4::text[], $5, $6,
         CASE WHEN $7::boolean THEN ST_SetSRID(ST_MakePoint($8, $9), 4326)::geography END
       WHERE (SELECT COUNT(*) FROM public.saved_search_alerts WHERE recipient_id = $1) < $10
       RETURNING ${ALERT_COLUMNS}`,
      [
        user.id,
        input.name,
        [...new Set(input.categoryIds)],
        [...new Set(input.dietaryTags)],
        input.minQuantity ?? null,
        input.maxDistanceKm,
        hasCenter,
        input.lng ?? 0,
        input.lat ?? 0,
        MAX_SEARCH_ALERTS_PER_RECIPIENT,
      ],
    );
    const row = inserted.rows[0];
    if (!row) {
      throw new ConflictException({
        errorCode: ERROR_CODES.CONFLICT,
        message: `You can keep up to ${MAX_SEARCH_ALERTS_PER_RECIPIENT} search alerts. Delete one to add another.`,
      });
    }
    return this.mapAlert(row);
  }

  async deleteAlert(user: AuthenticatedUser, alertId: string) {
    const result = await this.databaseService.query(
      `DELETE FROM public.saved_search_alerts WHERE id = $1 AND recipient_id = $2`,
      [alertId, user.id],
    );
    if (result.rowCount === 0) {
      throw new NotFoundException({
        errorCode: ERROR_CODES.NOT_FOUND,
        message: 'Search alert not found',
      });
    }
    return { deleted: true };
  }

  /**
   * Notifies every Recipient with an active alert matching a newly published listing: any or
   * one of its categories, all of its dietary tags, at least its minimum quantity, and within
   * its distance of the listing's approximate point. One notification per Recipient.
   * Never throws: a failed match must not fail publishing. Returns the number notified.
   */
  async notifyMatchingAlerts(listingId: string): Promise<number> {
    try {
      const result = await this.databaseService.query(
        `INSERT INTO public.notifications (
           user_id, event_type, title_en, title_bn, body_en, body_bn, reference_type,
           reference_id, channels_dispatched
         )
         SELECT DISTINCT ON (s.recipient_id)
           s.recipient_id, 'search_alert_match',
           'New food matches "' || s.name || '"',
           '"' || s.name || '" এর সাথে মিলে এমন নতুন খাবার',
           l.title || ' is available in ' || a.name_en || '.',
           l.title || ' ' || a.name_bn || ' এ পাওয়া যাচ্ছে।',
           'listing', l.id, '{in_app}'
         FROM public.listings l
         JOIN public.areas a ON a.id = l.area_id
         JOIN public.saved_search_alerts s ON s.is_active
         JOIN public.users u ON u.id = s.recipient_id AND u.status = 'active'
         WHERE l.id = $1
           AND l.status = 'listed'
           AND s.recipient_id <> l.donor_id
           AND (cardinality(s.category_ids) = 0 OR l.category_id = ANY(s.category_ids))
           AND s.dietary_tags <@ l.dietary_tags
           AND (s.min_quantity IS NULL OR l.remaining_quantity >= s.min_quantity)
           AND (
             s.center_location IS NULL
             OR ST_DWithin(s.center_location, l.approx_location, s.max_distance_km * 1000)
           )
         ORDER BY s.recipient_id, s.created_at`,
        [listingId],
      );
      return result.rowCount ?? 0;
    } catch (error) {
      this.logger.error(`Search alert matching failed for ${listingId}: ${(error as Error).message}`);
      return 0;
    }
  }

  private mapAlert(row: SearchAlertRow) {
    return {
      id: row.id,
      name: row.name,
      categoryIds: row.category_ids,
      dietaryTags: row.dietary_tags,
      minQuantity: row.min_quantity,
      maxDistanceKm: row.max_distance_km,
      center: row.lat === null || row.lng === null ? null : { lat: row.lat, lng: row.lng },
      isActive: row.is_active,
      createdAt: row.created_at,
    };
  }
}

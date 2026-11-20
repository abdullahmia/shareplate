import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { type AuthenticatedUser, ERROR_CODES } from '@shareplate/common';
import type {
  CreateRecurringScheduleInput,
  UpdateRecurringScheduleInput,
} from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';
import { SearchAlertsService } from '../search-alerts/search-alerts.service';

interface ScheduleRow {
  id: string;
  donor_id: string;
  template_listing_id: string;
  template_title: string;
  cron_days: number[];
  publish_time: string;
  timezone: string;
  is_active: boolean;
  last_generated_on: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
}

const SCHEDULE_COLUMNS = `
  s.id, s.donor_id, s.template_listing_id, l.title AS template_title, s.cron_days,
  to_char(s.publish_time, 'HH24:MI') AS publish_time, s.timezone, s.is_active,
  s.last_generated_on, s.created_at, s.updated_at`;

const MAX_GENERATIONS_PER_RUN = 200;

/**
 * Recurring listings (FR-21): a Donor repeats one of their listings on chosen weekdays at a
 * local publish time, e.g. a restaurant posting leftovers every weekday at 21:00.
 */
@Injectable()
export class RecurringListingsService {
  private readonly logger = new Logger(RecurringListingsService.name);

  constructor(
    private readonly databaseService: DatabaseService,
    private readonly searchAlertsService: SearchAlertsService,
  ) {}

  async createSchedule(user: AuthenticatedUser, input: CreateRecurringScheduleInput) {
    const template = await this.databaseService.query<{ donor_id: string }>(
      `SELECT donor_id FROM public.listings WHERE id = $1`,
      [input.templateListingId],
    );
    if (!template.rows[0]) {
      throw new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'Listing not found' });
    }
    if (template.rows[0].donor_id !== user.id) {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'You can only repeat your own listings',
      });
    }

    const inserted = await this.databaseService.query<{ id: string }>(
      `INSERT INTO public.recurring_listing_schedules (
         donor_id, template_listing_id, cron_days, publish_time, timezone, last_generated_on
       )
       -- A schedule created after today's publish time starts tomorrow
       VALUES (
         $1, $2, $3::int[], $4::time, $5,
         CASE WHEN (NOW() AT TIME ZONE $5)::time >= $4::time
           THEN (NOW() AT TIME ZONE $5)::date END
       )
       RETURNING id`,
      [user.id, input.templateListingId, input.days, input.publishTime, input.timezone],
    );
    return this.getSchedule(user, inserted.rows[0]!.id);
  }

  async listSchedules(user: AuthenticatedUser) {
    const result = await this.databaseService.query<ScheduleRow>(
      `SELECT ${SCHEDULE_COLUMNS}
       FROM public.recurring_listing_schedules s
       JOIN public.listings l ON l.id = s.template_listing_id
       WHERE s.donor_id = $1
       ORDER BY s.created_at DESC`,
      [user.id],
    );
    return result.rows.map((row) => this.mapSchedule(row));
  }

  async updateSchedule(
    user: AuthenticatedUser,
    scheduleId: string,
    input: UpdateRecurringScheduleInput,
  ) {
    const result = await this.databaseService.query(
      `UPDATE public.recurring_listing_schedules
       SET cron_days = COALESCE($3::int[], cron_days),
           publish_time = COALESCE($4::time, publish_time),
           is_active = COALESCE($5, is_active),
           updated_at = NOW()
       WHERE id = $1 AND donor_id = $2`,
      [scheduleId, user.id, input.days ?? null, input.publishTime ?? null, input.isActive ?? null],
    );
    if (result.rowCount === 0) throw this.scheduleNotFound();
    return this.getSchedule(user, scheduleId);
  }

  /**
   * Publishes today's listing for each schedule that is due in its own time zone and has not
   * run today. Each generated listing copies the template (with its private location) and
   * keeps the template's timing offsets from the prepared-at time, starting at publish time.
   * Safe across instances: due schedules are claimed with SKIP LOCKED. Returns the count.
   */
  async generateDueListings(): Promise<number> {
    const generatedIds: string[] = [];

    for (let i = 0; i < MAX_GENERATIONS_PER_RUN; i += 1) {
      const done = await this.databaseService.withTransaction(async (client) => {
        const due = await client.query<{ id: string; template_listing_id: string; local_date: string }>(
          `SELECT s.id, s.template_listing_id,
             to_char((NOW() AT TIME ZONE s.timezone)::date, 'YYYY-MM-DD') AS local_date
           FROM public.recurring_listing_schedules s
           JOIN public.users u ON u.id = s.donor_id
           WHERE s.is_active
             AND u.status = 'active'
             AND EXTRACT(ISODOW FROM NOW() AT TIME ZONE s.timezone)::int = ANY(s.cron_days)
             AND (NOW() AT TIME ZONE s.timezone)::time >= s.publish_time
             AND (s.last_generated_on IS NULL
               OR s.last_generated_on < (NOW() AT TIME ZONE s.timezone)::date)
           ORDER BY s.publish_time ASC
           LIMIT 1
           FOR UPDATE OF s SKIP LOCKED`,
        );
        const schedule = due.rows[0];
        if (!schedule) return true;

        const created = await client.query<{ id: string }>(
          `INSERT INTO public.listings (
             donor_id, organization_id, title, description, category_id, quantity,
             remaining_quantity, unit_id, dietary_tags, allergen_tags, storage_notes, prepared_at,
             expires_at, pickup_window_start, pickup_window_end, auto_accept_first_claim, area_id,
             approx_location, photos, safety_confirmed, status, template_source_id,
             recurring_schedule_id
           )
           SELECT t.donor_id, t.organization_id, t.title, t.description, t.category_id, t.quantity,
             t.quantity, t.unit_id, t.dietary_tags, t.allergen_tags, t.storage_notes, NOW(),
             NOW() + (t.expires_at - t.prepared_at),
             NOW() + (t.pickup_window_start - t.prepared_at),
             NOW() + (t.pickup_window_end - t.prepared_at),
             t.auto_accept_first_claim, t.area_id, t.approx_location, t.photos, TRUE, 'listed',
             t.id, $2
           FROM public.listings t
           WHERE t.id = $1
             -- Skip if the window would already be over, e.g. a template whose pickup ended
             -- before its prepared-at time
             AND t.pickup_window_end > t.prepared_at
           RETURNING id`,
          [schedule.template_listing_id, schedule.id],
        );

        const listingId = created.rows[0]?.id;
        if (listingId) {
          await client.query(
            `INSERT INTO public.listing_private_locations (
               listing_id, exact_address, exact_location, pickup_instructions, contact_phone
             )
             SELECT $1, exact_address, exact_location, pickup_instructions, contact_phone
             FROM public.listing_private_locations
             WHERE listing_id = $2`,
            [listingId, schedule.template_listing_id],
          );
          generatedIds.push(listingId);
        } else {
          this.logger.warn(`Recurring schedule ${schedule.id} has an unusable template; skipped`);
        }

        await client.query(
          `UPDATE public.recurring_listing_schedules
           SET last_generated_on = $2::date, updated_at = NOW()
           WHERE id = $1`,
          [schedule.id, schedule.local_date],
        );
        return false;
      });
      if (done) break;
    }

    for (const listingId of generatedIds) {
      await this.searchAlertsService.notifyMatchingAlerts(listingId);
    }
    return generatedIds.length;
  }

  private async getSchedule(user: AuthenticatedUser, scheduleId: string) {
    const result = await this.databaseService.query<ScheduleRow>(
      `SELECT ${SCHEDULE_COLUMNS}
       FROM public.recurring_listing_schedules s
       JOIN public.listings l ON l.id = s.template_listing_id
       WHERE s.id = $1 AND s.donor_id = $2`,
      [scheduleId, user.id],
    );
    const row = result.rows[0];
    if (!row) throw this.scheduleNotFound();
    return this.mapSchedule(row);
  }

  private scheduleNotFound() {
    return new NotFoundException({
      errorCode: ERROR_CODES.NOT_FOUND,
      message: 'Recurring schedule not found',
    });
  }

  private mapSchedule(row: ScheduleRow) {
    return {
      id: row.id,
      templateListingId: row.template_listing_id,
      templateTitle: row.template_title,
      days: row.cron_days,
      publishTime: row.publish_time,
      timezone: row.timezone,
      isActive: row.is_active,
      lastGeneratedOn: row.last_generated_on,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  }
}

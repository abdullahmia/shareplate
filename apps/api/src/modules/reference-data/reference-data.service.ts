import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { type AuthenticatedUser, ERROR_CODES, type ReferenceDataType } from '@shareplate/common';
import type { ReferenceDataInput } from '@shareplate/validations';
import type { PoolClient } from 'pg';
import { DatabaseService } from '../../database/database.service';
import { diffSnapshots, recordAuditLog } from '../audit/audit-log';

type Snapshot = Record<string, unknown> & { id: string; nameEn: string };

interface ReferenceTable {
  table: string;
  /** Columns returned to the admin editor, aliased to the API field names. */
  select: string;
  /** API field name -> column, for the fields an admin may set. */
  columns: Record<string, string>;
  /** The field holding the unique key, reported on a duplicate. */
  uniqueField: string;
  /** Listings using an item, so the editor can say what a change affects. */
  usage: string;
  orderBy: string;
}

/** Fixed table metadata per reference type; nothing here comes from input. */
const REFERENCE_TABLES: Record<ReferenceDataType, ReferenceTable> = {
  categories: {
    table: 'food_categories',
    select: `slug, name_en AS "nameEn", name_bn AS "nameBn", icon, sort_order AS "sortOrder",
      is_active AS "isActive", created_at AS "createdAt"`,
    columns: {
      slug: 'slug',
      nameEn: 'name_en',
      nameBn: 'name_bn',
      icon: 'icon',
      sortOrder: 'sort_order',
      isActive: 'is_active',
    },
    uniqueField: 'slug',
    usage: `(SELECT COUNT(*)::int FROM public.listings l WHERE l.category_id = t.id)`,
    orderBy: 't.sort_order ASC, t.name_en ASC',
  },
  allergens: {
    table: 'allergen_tags',
    select: `slug, name_en AS "nameEn", name_bn AS "nameBn", is_active AS "isActive",
      created_at AS "createdAt"`,
    columns: { slug: 'slug', nameEn: 'name_en', nameBn: 'name_bn', isActive: 'is_active' },
    uniqueField: 'slug',
    usage: `(SELECT COUNT(*)::int FROM public.listings l WHERE t.id = ANY(l.allergen_tags))`,
    orderBy: 't.name_en ASC',
  },
  units: {
    table: 'measurement_units',
    select: `code, name_en AS "nameEn", name_bn AS "nameBn",
      meals_per_unit::float8 AS "mealsPerUnit", kg_per_unit::float8 AS "kgPerUnit",
      is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"`,
    columns: {
      code: 'code',
      nameEn: 'name_en',
      nameBn: 'name_bn',
      mealsPerUnit: 'meals_per_unit',
      kgPerUnit: 'kg_per_unit',
      isActive: 'is_active',
    },
    uniqueField: 'code',
    usage: `(SELECT COUNT(*)::int FROM public.listings l WHERE l.unit_id = t.id)`,
    orderBy: 't.name_en ASC',
  },
  areas: {
    table: 'areas',
    select: `slug, city, name_en AS "nameEn", name_bn AS "nameBn",
      ST_Y(center_location::geometry) AS lat, ST_X(center_location::geometry) AS lng,
      is_active AS "isActive", created_at AS "createdAt"`,
    columns: { slug: 'slug', city: 'city', nameEn: 'name_en', nameBn: 'name_bn', isActive: 'is_active' },
    uniqueField: 'slug',
    usage: `(SELECT COUNT(*)::int FROM public.listings l WHERE l.area_id = t.id)`,
    orderBy: 't.city ASC, t.name_en ASC',
  },
};

const PG_UNIQUE_VIOLATION = '23505';

/**
 * Configurable reference lists used across the app, e.g. by the listing wizard (FR-57, NFR-19).
 * Administrators manage them without code changes (Spec 10).
 */
@Injectable()
export class ReferenceDataService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getActiveReferenceData() {
    const [categories, allergenTags, units, areas] = await Promise.all([
      this.databaseService.query<{
        id: string;
        slug: string;
        name_en: string;
        name_bn: string;
        icon: string | null;
      }>(
        `SELECT id, slug, name_en, name_bn, icon
         FROM public.food_categories
         WHERE is_active
         ORDER BY sort_order ASC, name_en ASC`,
      ),
      this.databaseService.query<{ id: string; slug: string; name_en: string; name_bn: string }>(
        `SELECT id, slug, name_en, name_bn
         FROM public.allergen_tags
         WHERE is_active
         ORDER BY name_en ASC`,
      ),
      this.databaseService.query<{ id: string; code: string; name_en: string; name_bn: string }>(
        `SELECT id, code, name_en, name_bn
         FROM public.measurement_units
         WHERE is_active
         ORDER BY name_en ASC`,
      ),
      this.databaseService.query<{
        id: string;
        slug: string;
        city: string;
        name_en: string;
        name_bn: string;
        lat: number;
        lng: number;
      }>(
        `SELECT id, slug, city, name_en, name_bn,
           ST_Y(center_location::geometry) AS lat,
           ST_X(center_location::geometry) AS lng
         FROM public.areas
         WHERE is_active
         ORDER BY city ASC, name_en ASC`,
      ),
    ]);

    return {
      categories: categories.rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        nameEn: row.name_en,
        nameBn: row.name_bn,
        icon: row.icon,
      })),
      allergenTags: allergenTags.rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        nameEn: row.name_en,
        nameBn: row.name_bn,
      })),
      units: units.rows.map((row) => ({
        id: row.id,
        code: row.code,
        nameEn: row.name_en,
        nameBn: row.name_bn,
      })),
      areas: areas.rows.map((row) => ({
        id: row.id,
        slug: row.slug,
        city: row.city,
        nameEn: row.name_en,
        nameBn: row.name_bn,
        lat: row.lat,
        lng: row.lng,
      })),
    };
  }

  /** Every item of every list, including inactive ones, for the admin editor (FR-57). */
  async getAllForAdmin() {
    const entries = await Promise.all(
      (Object.keys(REFERENCE_TABLES) as ReferenceDataType[]).map(async (type) => {
        const meta = REFERENCE_TABLES[type];
        const result = await this.databaseService.query<Snapshot & { usageCount: number }>(
          `SELECT t.id, ${meta.select}, ${meta.usage} AS "usageCount"
           FROM public.${meta.table} t
           ORDER BY ${meta.orderBy}`,
        );
        return [type, result.rows.map((row) => this.normalizeRow(row))] as const;
      }),
    );
    return Object.fromEntries(entries) as Record<
      ReferenceDataType,
      (Snapshot & { usageCount: number })[]
    >;
  }

  /**
   * Adds an item to a list (FR-57, NFR-19); it is selectable at once, with no deploy. The
   * change is audited (FR-56).
   */
  async createItem(
    admin: AuthenticatedUser,
    type: ReferenceDataType,
    input: ReferenceDataInput,
    ipAddress: string | null,
  ) {
    const meta = REFERENCE_TABLES[type];
    const fields = input as Record<string, unknown>;
    const columns: string[] = [];
    const values: string[] = [];
    const params: unknown[] = [];
    for (const [field, column] of Object.entries(meta.columns)) {
      if (fields[field] === undefined) continue;
      params.push(fields[field]);
      columns.push(column);
      values.push(`$${params.length}`);
    }
    if (type === 'areas') {
      params.push(fields.lng, fields.lat);
      columns.push('center_location');
      values.push(
        `ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)::geography`,
      );
    }

    return this.databaseService.withTransaction(async (client) => {
      const inserted = await this.runUnique(meta, () =>
        client.query<{ id: string }>(
          `INSERT INTO public.${meta.table} (${columns.join(', ')})
           VALUES (${values.join(', ')})
           RETURNING id`,
          params,
        ),
      );
      const id = inserted.rows[0]!.id;
      const after = await this.snapshot(client, type, id);
      await recordAuditLog(client, {
        actorId: admin.id,
        action: 'refdata.create',
        targetType: 'reference_data',
        targetId: id,
        ipAddress,
        metadata: { type, label: after.nameEn, after: this.withoutTimestamps(after) },
      });
      return after;
    });
  }

  /**
   * Changes an item, or deactivates it with `isActive: false`; items are never deleted
   * because listings and the handover ledger refer to them. A new unit conversion rate
   * applies to handovers confirmed afterwards (FR-50). Audited with before/after (FR-56).
   */
  async updateItem(
    admin: AuthenticatedUser,
    type: ReferenceDataType,
    id: string,
    input: Partial<ReferenceDataInput>,
    ipAddress: string | null,
  ) {
    const meta = REFERENCE_TABLES[type];
    const fields = input as Record<string, unknown>;

    return this.databaseService.withTransaction(async (client) => {
      const before = await this.snapshot(client, type, id, true);

      const sets: string[] = [];
      const params: unknown[] = [id];
      for (const [field, column] of Object.entries(meta.columns)) {
        if (fields[field] === undefined) continue;
        params.push(fields[field]);
        sets.push(`${column} = $${params.length}`);
      }
      if (type === 'areas' && (fields.lat !== undefined || fields.lng !== undefined)) {
        params.push(fields.lng ?? before.lng, fields.lat ?? before.lat);
        sets.push(
          `center_location = ST_SetSRID(ST_MakePoint($${params.length - 1}, $${params.length}), 4326)::geography`,
        );
      }
      if (type === 'units') sets.push('updated_at = NOW()');

      if (sets.length > 0) {
        await this.runUnique(meta, () =>
          client.query(`UPDATE public.${meta.table} SET ${sets.join(', ')} WHERE id = $1`, params),
        );
      }

      const after = await this.snapshot(client, type, id);
      const diff = diffSnapshots(this.withoutTimestamps(before), this.withoutTimestamps(after));
      if (Object.keys(diff.after).length > 0) {
        await recordAuditLog(client, {
          actorId: admin.id,
          action: 'refdata.update',
          targetType: 'reference_data',
          targetId: id,
          ipAddress,
          metadata: { type, label: after.nameEn, ...diff },
        });
      }
      return after;
    });
  }

  private async snapshot(client: PoolClient, type: ReferenceDataType, id: string, lock = false) {
    const meta = REFERENCE_TABLES[type];
    const result = await client.query<Snapshot>(
      `SELECT t.id, ${meta.select}, ${meta.usage} AS "usageCount"
       FROM public.${meta.table} t
       WHERE t.id = $1
       ${lock ? 'FOR UPDATE OF t' : ''}`,
      [id],
    );
    const row = result.rows[0];
    if (!row) {
      throw new NotFoundException({ errorCode: ERROR_CODES.NOT_FOUND, message: 'Item not found' });
    }
    return this.normalizeRow(row);
  }

  /** Runs a write, turning a duplicate slug or code into a field error. */
  private async runUnique<T>(meta: ReferenceTable, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if ((error as { code?: string }).code === PG_UNIQUE_VIOLATION) {
        const message = `This ${meta.uniqueField} is already used`;
        throw new ConflictException({
          errorCode: ERROR_CODES.CONFLICT,
          message,
          details: { [meta.uniqueField]: [message] },
        });
      }
      throw error;
    }
  }

  private normalizeRow<T extends Record<string, unknown>>(row: T): T {
    const out: Record<string, unknown> = { ...row };
    for (const key of ['createdAt', 'updatedAt']) {
      if (out[key] instanceof Date) out[key] = (out[key] as Date).toISOString();
    }
    return out as T;
  }

  /** The editable fields only, for audit snapshots. */
  private withoutTimestamps(row: Record<string, unknown>) {
    const { createdAt: _c, updatedAt: _u, usageCount: _n, id: _id, ...rest } = row;
    return rest;
  }
}

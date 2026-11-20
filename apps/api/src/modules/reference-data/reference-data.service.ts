import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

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
}

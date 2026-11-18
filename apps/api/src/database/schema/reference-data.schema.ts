import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { geographyPoint } from './geography.type';

// Configurable reference data from migration 0001 (NFR-19, FR-50, FR-57)

export const foodCategories = pgTable('food_categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('food_categories_slug_key'),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  icon: text('icon'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const allergenTags = pgTable('allergen_tags', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique('allergen_tags_slug_key'),
  nameEn: text('name_en').notNull(),
  nameBn: text('name_bn').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
}).enableRLS();

export const measurementUnits = pgTable(
  'measurement_units',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    code: text('code').notNull().unique('measurement_units_code_key'),
    nameEn: text('name_en').notNull(),
    nameBn: text('name_bn').notNull(),
    mealsPerUnit: numeric('meals_per_unit', { precision: 10, scale: 4 }).notNull(),
    kgPerUnit: numeric('kg_per_unit', { precision: 10, scale: 4 }).notNull(),
    isActive: boolean('is_active').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => sql`now()`),
  },
  (table) => [
    check('measurement_units_meals_per_unit_check', sql`${table.mealsPerUnit} > 0`),
    check('measurement_units_kg_per_unit_check', sql`${table.kgPerUnit} >= 0`),
  ],
).enableRLS();

export const areas = pgTable(
  'areas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    slug: text('slug').notNull().unique('areas_slug_key'),
    city: text('city').notNull().default('Dhaka'),
    nameEn: text('name_en').notNull(),
    nameBn: text('name_bn').notNull(),
    centerLocation: geographyPoint('center_location').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_areas_center_location').using('gist', table.centerLocation)],
).enableRLS();

export type FoodCategory = typeof foodCategories.$inferSelect;
export type AllergenTag = typeof allergenTags.$inferSelect;
export type MeasurementUnit = typeof measurementUnits.$inferSelect;
export type Area = typeof areas.$inferSelect;

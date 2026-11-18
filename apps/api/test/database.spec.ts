import type { PGlite } from '@electric-sql/pglite';
import { generateDrizzleJson, generateMigration } from 'drizzle-kit/api';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isUniqueViolation } from '../src/database/database.errors';
import * as schema from '../src/database/schema';
import { areas, parseEwkbPoint } from '../src/database/schema';
import {
  createPostgres,
  createTestDatabase,
  readMigrations,
  type TestDatabase,
} from './support/test-database';

/**
 * Catalog snapshot of the `public` schema as Postgres itself normalizes it, so the same
 * definition compares equal whether it came from a SQL migration or the Drizzle schema.
 * Policies, functions, triggers and views stay SQL-only and are not part of the snapshot.
 */
async function snapshotPublicSchema(client: PGlite) {
  const query = async <T>(sql: string) => (await client.query<T>(sql)).rows;

  return {
    enums: await query(`
      SELECT t.typname AS name, array_agg(e.enumlabel ORDER BY e.enumsortorder) AS labels
      FROM pg_type t
      JOIN pg_enum e ON e.enumtypid = t.oid
      WHERE t.typnamespace = 'public'::regnamespace
      GROUP BY t.typname
      ORDER BY t.typname`),
    tables: await query(`
      SELECT c.relname AS name, c.relrowsecurity AS rls
      FROM pg_class c
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relkind = 'r'
        AND c.relname <> 'spatial_ref_sys'
      ORDER BY c.relname`),
    columns: await query(`
      SELECT c.relname AS "table", a.attname AS name, format_type(a.atttypid, a.atttypmod) AS type,
             a.attnotnull AS "notNull", pg_get_expr(d.adbin, d.adrelid) AS "default"
      FROM pg_attribute a
      JOIN pg_class c ON c.oid = a.attrelid
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relkind = 'r'
        AND c.relname <> 'spatial_ref_sys'
        AND a.attnum > 0
        AND NOT a.attisdropped
      ORDER BY c.relname, a.attname`),
    constraints: await query(`
      SELECT c.relname AS "table", k.conname AS name, pg_get_constraintdef(k.oid) AS definition
      FROM pg_constraint k
      JOIN pg_class c ON c.oid = k.conrelid
      WHERE c.relnamespace = 'public'::regnamespace
        AND c.relname <> 'spatial_ref_sys'
      ORDER BY c.relname, k.conname`),
    indexes: await query(`
      SELECT tablename AS "table", indexname AS name, indexdef AS definition
      FROM pg_indexes
      WHERE schemaname = 'public' AND tablename <> 'spatial_ref_sys'
      ORDER BY tablename, indexname`),
  };
}

describe('Drizzle schema parity with the Supabase migrations', () => {
  it('describes exactly the tables, columns, constraints and indexes the migrations create', async () => {
    const fromMigrations = await createPostgres();
    for (const migration of readMigrations()) {
      await fromMigrations.exec(migration.sql);
    }

    const fromDrizzle = await createPostgres();
    await fromDrizzle.exec(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
      CREATE EXTENSION IF NOT EXISTS postgis;
      CREATE EXTENSION IF NOT EXISTS pg_trgm;`);
    const statements = await generateMigration(
      generateDrizzleJson({}),
      generateDrizzleJson(schema),
    );
    // drizzle-kit quotes custom type names, which Postgres would read as an identifier
    await fromDrizzle.exec(
      statements.join('\n').replaceAll('"geography(Point,4326)"', 'geography(Point,4326)'),
    );

    try {
      expect(await snapshotPublicSchema(fromDrizzle)).toEqual(
        await snapshotPublicSchema(fromMigrations),
      );
    } finally {
      await Promise.all([fromMigrations.close(), fromDrizzle.close()]);
    }
  }, 60_000);
});

describe('Database helpers', () => {
  let database: TestDatabase;
  beforeAll(async () => {
    database = await createTestDatabase();
  }, 30_000);
  afterAll(() => database.close());

  it('round-trips PostGIS points as { lat, lng }', async () => {
    const [area] = await database.db
      .insert(areas)
      .values({
        slug: 'test-area',
        nameEn: 'Test Area',
        nameBn: 'Test Area',
        centerLocation: { lat: 23.7461, lng: 90.3742 },
      })
      .returning();
    expect(area?.centerLocation).toEqual({ lat: 23.7461, lng: 90.3742 });

    const [{ lat, lng }] = (
      await database.client.query<{ lat: number; lng: number }>(
        `SELECT ST_Y(center_location::geometry) AS lat, ST_X(center_location::geometry) AS lng
         FROM public.areas WHERE slug = 'test-area'`,
      )
    ).rows as [{ lat: number; lng: number }];
    expect({ lat, lng }).toEqual({ lat: 23.7461, lng: 90.3742 });
  });

  it('decodes big-endian WKB and rejects geometries that are not points', () => {
    // POINT(90.5 23.25) as big-endian WKB without an SRID
    expect(parseEwkbPoint('00000000014056A000000000004037400000000000')).toEqual({
      lng: 90.5,
      lat: 23.25,
    });
    // LINESTRING header
    expect(() => parseEwkbPoint('010200000000000000')).toThrow('Expected a PostGIS point');
  });

  it('recognises unique violations wrapped by Drizzle', async () => {
    const duplicate = database.db
      .insert(areas)
      .values({
        slug: 'dhanmondi',
        nameEn: 'Dhanmondi',
        nameBn: 'Dhanmondi',
        centerLocation: { lat: 23.7461, lng: 90.3742 },
      })
      .then(
        () => null,
        (error: unknown) => error,
      );
    const error = await duplicate;
    expect(isUniqueViolation(error)).toBe(true);
    expect(isUniqueViolation(new Error('other'))).toBe(false);
    expect(await database.db.select().from(areas).where(eq(areas.slug, 'dhanmondi'))).toHaveLength(
      1,
    );
  });
});

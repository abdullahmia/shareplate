import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { uuid_ossp } from '@electric-sql/pglite/contrib/uuid_ossp';
import { postgis } from '@electric-sql/pglite-postgis';
import type { AuthenticatedUser, UserRole, UserStatus } from '@shareplate/common';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/pglite';
import { randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Database, DatabaseService } from '../../src/database/database.service';
import * as schema from '../../src/database/schema';
import {
  type NewOrganization,
  type NewOrganizationDocument,
  type Organization,
  type OrganizationDocument,
  organizationDocuments,
  organizationMembers,
  organizations,
  users,
} from '../../src/database/schema';

const SUPABASE_DIR = join(__dirname, '../../../../supabase');
const MIGRATIONS_DIR = join(SUPABASE_DIR, 'migrations');

export interface TestDatabase {
  client: PGlite;
  db: Database;
  /** Removes every account and everything that belongs to one; reference data stays. */
  reset: () => Promise<void>;
  close: () => Promise<void>;
}

/** In-process Postgres with PostGIS and stand-ins for the Supabase-managed schemas. */
export async function createPostgres(): Promise<PGlite> {
  const client = await PGlite.create({ extensions: { postgis, pg_trgm, uuid_ossp } });
  await client.exec(readFileSync(join(__dirname, 'supabase-stub.sql'), 'utf8'));
  return client;
}

export function readMigrations(): { name: string; sql: string }[] {
  return readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith('.sql'))
    .sort()
    .map((name) => ({ name, sql: readFileSync(join(MIGRATIONS_DIR, name), 'utf8') }));
}

/** A database built from the real Supabase migrations and seed data. */
export async function createTestDatabase(): Promise<TestDatabase> {
  const client = await createPostgres();
  for (const migration of readMigrations()) {
    await client.exec(migration.sql);
  }
  await client.exec(readFileSync(join(SUPABASE_DIR, 'seed.sql'), 'utf8'));

  return {
    client,
    db: drizzle(client, { schema }) as unknown as Database,
    reset: async () => {
      await client.exec('TRUNCATE auth.users, public.users CASCADE');
    },
    close: () => client.close(),
  };
}

/** A `DatabaseService` backed by the test database, with the given Supabase admin stub. */
export function createDatabaseService(
  database: TestDatabase,
  supabaseAdmin: unknown = {},
): DatabaseService {
  return { db: database.db, supabaseAdmin } as unknown as DatabaseService;
}

export interface TestUserInput {
  id?: string;
  name?: string;
  email?: string | null;
  phone?: string | null;
  role?: UserRole;
  status?: UserStatus;
}

/**
 * Signs a user up the way Supabase Auth does (the `auth.users` trigger provisions
 * `public.users`), then applies the requested role and status directly.
 */
export async function createTestUser(
  database: TestDatabase,
  input: TestUserInput = {},
): Promise<AuthenticatedUser> {
  const id = input.id ?? randomUUID();
  const name = input.name ?? 'Test User';
  const email = input.email === undefined ? `user-${id.slice(0, 8)}@shareplate.test` : input.email;
  const role = input.role ?? 'donor';
  const status = input.status ?? 'active';
  await database.client.query(
    `INSERT INTO auth.users (id, email, phone, raw_user_meta_data) VALUES ($1, $2, $3, $4)`,
    [id, email, input.phone ?? null, JSON.stringify({ name })],
  );
  await database.db.update(users).set({ role, status }).where(eq(users.id, id));
  return { id, name, email, phone: input.phone ?? null, role, status, language: 'en' };
}

/** Inserts an organization owned by `owner`, with the owner membership. */
export async function createTestOrganization(
  database: TestDatabase,
  owner: AuthenticatedUser,
  overrides: Partial<NewOrganization> = {},
): Promise<Organization> {
  const [organization] = await database.db
    .insert(organizations)
    .values({
      ownerUserId: owner.id,
      orgRole: 'recipient',
      name: 'Asha Shelter',
      orgType: 'shelter',
      registrationNumber: 'NGO-2024-001',
      contactPersonName: 'Rahima Begum',
      contactPhone: '+8801711000000',
      addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
      estimatedBeneficiaries: 120,
      ...overrides,
    })
    .returning();
  await database.db
    .insert(organizationMembers)
    .values({ organizationId: organization!.id, userId: owner.id, memberRole: 'owner' });
  return organization!;
}

export async function createTestDocument(
  database: TestDatabase,
  organizationId: string,
  overrides: Partial<NewOrganizationDocument> = {},
): Promise<OrganizationDocument> {
  const [document] = await database.db
    .insert(organizationDocuments)
    .values({
      organizationId,
      documentType: 'registration_certificate',
      filePath: `${organizationId}/${randomUUID()}.pdf`,
      fileName: 'certificate.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 1024,
      ...overrides,
    })
    .returning();
  return document!;
}

export async function getAreaId(database: TestDatabase, slug = 'dhanmondi'): Promise<string> {
  const [area] = await database.db
    .select({ id: schema.areas.id })
    .from(schema.areas)
    .where(eq(schema.areas.slug, slug));
  return area!.id;
}

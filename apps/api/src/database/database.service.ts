import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { type ExtractTablesWithRelations, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { PgDatabase, PgQueryResultHKT, PgTransaction } from 'drizzle-orm/pg-core';
import { Pool } from 'pg';
import { loadEnvConfig } from '../config/env.config';
import * as schema from './schema';

export type DatabaseSchema = typeof schema;

/** Drizzle database bound to the Shareplat schema (node-postgres in the app, PGlite in tests). */
export type Database = PgDatabase<PgQueryResultHKT, DatabaseSchema>;

export type DatabaseTransaction = PgTransaction<
  PgQueryResultHKT,
  DatabaseSchema,
  ExtractTablesWithRelations<DatabaseSchema>
>;

/** Either the root database or an open transaction, for helpers used in both contexts. */
export type DatabaseExecutor = Database | DatabaseTransaction;

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly pool: Pool;
  public readonly db: Database;
  public readonly supabaseAdmin: SupabaseClient;

  constructor() {
    const env = loadEnvConfig();
    this.pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30000,
    });
    this.db = drizzle(this.pool, { schema });

    this.supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  async checkHealth(): Promise<{ status: 'up' | 'degraded'; latencyMs: number }> {
    const start = Date.now();
    try {
      await this.db.execute(sql`SELECT 1`);
      return { status: 'up', latencyMs: Date.now() - start };
    } catch {
      return { status: 'degraded', latencyMs: Date.now() - start };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

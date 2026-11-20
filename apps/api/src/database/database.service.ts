import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';
import { loadEnvConfig } from '../config/env.config';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  private readonly pool: Pool;
  public readonly supabaseAdmin: SupabaseClient;
  private readonly supabaseUrl: string;
  private readonly supabaseSecretKey: string;

  constructor() {
    const env = loadEnvConfig();
    this.supabaseUrl = env.SUPABASE_URL;
    this.supabaseSecretKey = env.SUPABASE_SECRET_KEY;
    this.pool = new Pool({
      connectionString: env.DATABASE_URL,
      max: 20,
      idleTimeoutMillis: 30000,
    });
    // An idle client can lose its connection (e.g. the pooler drops it). pg emits that on the
    // pool, and an unhandled 'error' event would crash the process; the pool already discards
    // the broken client and opens a new one on the next query, so logging is enough.
    this.pool.on('error', (error) => {
      this.logger.warn(`Idle database connection error: ${error.message}`);
    });

    this.supabaseAdmin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }

  /**
   * Returns a new, single-use auth client for flows that sign a user in (password, OTP).
   * A sign-in stores the user's session on the client it runs on, and supabase-js then sends
   * that session's token instead of the service key on every Storage and REST call. Running
   * sign-ins on the shared `supabaseAdmin` would make its later calls act as whichever user
   * signed in last, so they must never use it.
   */
  createUserAuthClient(): SupabaseClient['auth'] {
    return createClient(this.supabaseUrl, this.supabaseSecretKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }).auth;
  }

  async query<T extends QueryResultRow = QueryResultRow>(
    sql: string,
    params: unknown[] = [],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(sql, params);
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async checkHealth(): Promise<{ status: 'up' | 'degraded'; latencyMs: number }> {
    const start = Date.now();
    try {
      await this.pool.query('SELECT 1');
      return { status: 'up', latencyMs: Date.now() - start };
    } catch {
      return { status: 'degraded', latencyMs: Date.now() - start };
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

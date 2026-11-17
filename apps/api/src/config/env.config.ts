import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  SUPABASE_URL: z.string().url().default('http://127.0.0.1:54321'),
  SUPABASE_ANON_KEY: z.string().min(1).default('dev-anon-key'),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).default('dev-service-role-key'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@127.0.0.1:54322/postgres'),
  SENTRY_DSN: z.string().optional().default(''),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function loadEnvConfig(rawEnv: Record<string, string | undefined> = process.env): EnvConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const formatted = JSON.stringify(parsed.error.flatten().fieldErrors, null, 2);
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  return parsed.data;
}

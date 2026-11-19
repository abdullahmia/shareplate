import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:3000'),
  SUPABASE_URL: z.string().url().default('http://127.0.0.1:54321'),
  SUPABASE_PUBLISHABLE_KEY: z.string().min(1).default('dev-publishable-key'),
  SUPABASE_SECRET_KEY: z.string().min(1).default('dev-secret-key'),
  SUPABASE_JWKS_URL: z
    .string()
    .url()
    .default('http://127.0.0.1:54321/auth/v1/.well-known/jwks.json'),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://postgres:postgres@127.0.0.1:54322/postgres'),
  SENTRY_DSN: z.string().optional().default(''),
  /**
   * Development only: a fixed code that verifies any account still awaiting OTP verification,
   * used while no transactional email provider is configured. While set, no OTP emails are
   * sent. Leave unset (or empty) to use real Supabase OTPs; never allowed in production.
   */
  AUTH_DEV_OTP_CODE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .regex(/^\d{6}$/, 'AUTH_DEV_OTP_CODE must be a 6-digit code')
      .optional(),
  ),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function loadEnvConfig(rawEnv: Record<string, string | undefined> = process.env): EnvConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const formatted = JSON.stringify(parsed.error.flatten().fieldErrors, null, 2);
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  if (parsed.data.NODE_ENV === 'production' && parsed.data.AUTH_DEV_OTP_CODE) {
    throw new Error(
      'Invalid environment configuration: AUTH_DEV_OTP_CODE must not be set in production, ' +
        'it would let anyone verify an unverified account',
    );
  }
  return parsed.data;
}

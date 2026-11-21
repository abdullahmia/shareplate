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
   * sent. Leave unset (or empty) to use real Supabase OTPs. Refused in production unless
   * `AUTH_DEV_OTP_ALLOW_IN_PRODUCTION=true`.
   */
  AUTH_DEV_OTP_CODE: z.preprocess(
    (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
    z
      .string()
      .regex(/^\d{6}$/, 'AUTH_DEV_OTP_CODE must be a 6-digit code')
      .optional(),
  ),
  /**
   * Deliberate opt-in to `AUTH_DEV_OTP_CODE` when NODE_ENV=production, for a test or pre-launch
   * deployment without an email provider. Anyone who knows the code can then activate an
   * account for an email or phone they do not own.
   */
  AUTH_DEV_OTP_ALLOW_IN_PRODUCTION: z.enum(['true', 'false']).default('false'),
  /** Base URL of the web app, for links in emails (FR-38). */
  WEB_APP_URL: z.string().url().default('http://localhost:3300'),
  /**
   * Email delivery (FR-38): `log` writes emails to the API log (development), `resend` sends
   * them through Resend with `RESEND_API_KEY` from `EMAIL_FROM`.
   */
  EMAIL_DRIVER: z.enum(['log', 'resend']).default('log'),
  RESEND_API_KEY: z.string().optional().default(''),
  EMAIL_FROM: z.string().min(3).default('Shareplate <no-reply@shareplate.local>'),
  /** Inbox that receives public Contact page inquiries (FR-58). */
  SUPPORT_EMAIL: z.string().email().default('support@shareplate.local'),
  /** SMS delivery (FR-39): only `log` until a Bangladeshi SMS gateway is chosen. */
  SMS_DRIVER: z.enum(['log']).default('log'),
});

export type EnvConfig = z.infer<typeof envSchema>;

export function loadEnvConfig(rawEnv: Record<string, string | undefined> = process.env): EnvConfig {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const formatted = JSON.stringify(parsed.error.flatten().fieldErrors, null, 2);
    throw new Error(`Invalid environment configuration:\n${formatted}`);
  }
  if (parsed.data.EMAIL_DRIVER === 'resend' && !parsed.data.RESEND_API_KEY) {
    throw new Error('Invalid environment configuration: EMAIL_DRIVER=resend needs RESEND_API_KEY');
  }
  if (
    parsed.data.NODE_ENV === 'production' &&
    parsed.data.AUTH_DEV_OTP_CODE &&
    parsed.data.AUTH_DEV_OTP_ALLOW_IN_PRODUCTION !== 'true'
  ) {
    throw new Error(
      'Invalid environment configuration: AUTH_DEV_OTP_CODE must not be set in production, ' +
        'it would let anyone verify an unverified account. Set ' +
        'AUTH_DEV_OTP_ALLOW_IN_PRODUCTION=true to allow it deliberately',
    );
  }
  return parsed.data;
}

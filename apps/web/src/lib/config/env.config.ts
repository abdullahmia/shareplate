export const envConfig = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1',
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  supabasePublishableKey:
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'dev-publishable-key',
  /** Support inbox shown on the Contact page and in the public footer (FR-58). */
  supportEmail: process.env.NEXT_PUBLIC_SUPPORT_EMAIL ?? 'support@shareplate.local',
} as const;

/**
 * The API as seen from the Next.js server, for server-rendered data such as the home page
 * statistics (NFR-01). Server-only: undefined in the browser bundle, so it falls back.
 */
export const serverApiUrl = process.env.API_INTERNAL_URL ?? envConfig.apiUrl;

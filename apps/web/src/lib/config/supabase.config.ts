import { createClient } from '@supabase/supabase-js';
import { envConfig } from './env.config';

/**
 * Browser Supabase client used strictly for Auth sign-in/session and Realtime subscriptions (ARCH-02).
 */
export const supabaseBrowserClient = createClient(
  envConfig.supabaseUrl,
  envConfig.supabasePublishableKey,
);

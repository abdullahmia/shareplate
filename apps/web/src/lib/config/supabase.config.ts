import { createClient } from '@supabase/supabase-js';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';
import { envConfig } from './env.config';

/**
 * Browser Supabase client used strictly for Auth sign-in/session and Realtime subscriptions (ARCH-02).
 *
 * Users sign in through the API, so this client never holds a Supabase Auth session. By
 * default supabase-js then re-authorizes Realtime with the publishable key (on heartbeats and
 * reconnects), and channels joined after that run as `anon`, so RLS silently drops their
 * events. Realtime therefore always uses the API session's access token instead.
 */
export const supabaseBrowserClient = createClient(
  envConfig.supabaseUrl,
  envConfig.supabasePublishableKey,
  {
    realtime: {
      accessToken: async () => localStorageService.getItem<string>(STORAGE_KEYS.ACCESS_TOKEN),
    },
  },
);

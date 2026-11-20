import { afterEach, describe, expect, it, vi } from 'vitest';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';

const createClient = vi.fn((..._args: unknown[]) => ({}));
vi.mock('@supabase/supabase-js', () => ({ createClient: (...args: unknown[]) => createClient(...args) }));

afterEach(() => window.localStorage.clear());

describe('Supabase browser client', () => {
  it('authorizes Realtime with the API session token, never the publishable key', async () => {
    await import('./supabase.config');
    const options = createClient.mock.calls[0]![2] as { realtime: { accessToken: () => Promise<string | null> } };

    window.localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, JSON.stringify('user-jwt'));
    await expect(options.realtime.accessToken()).resolves.toBe('user-jwt');

    window.localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    await expect(options.realtime.accessToken()).resolves.toBeNull();
  });
});

'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabaseBrowserClient } from '@/lib/config/supabase.config';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';
import { useSessionStore } from '@/lib/stores/session.store';

/**
 * Live notifications (FR-37, NFR-03): refreshes the bell and notification center as soon as
 * a notification for the user is inserted. Realtime applies the user's RLS, so only their own
 * rows arrive; the notification queries also poll every 30 seconds as a fallback.
 */
export function useRealtimeNotifications(): void {
  const userId = useSessionStore((s) => s.user?.id);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const token = localStorageService.getItem<string>(STORAGE_KEYS.ACCESS_TOKEN);
    if (!token) return;
    void supabaseBrowserClient.realtime.setAuth(token);

    const refresh = () => void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.NOTIFICATIONS });
    const channel = supabaseBrowserClient
      .channel(`notifications:${userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
        refresh,
      )
      .subscribe();

    return () => {
      void supabaseBrowserClient.removeChannel(channel);
    };
  }, [userId, queryClient]);
}

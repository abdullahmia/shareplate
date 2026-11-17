'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabaseBrowserClient } from '@/lib/config/supabase.config';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import { useSessionStore } from '@/lib/stores/session.store';

/**
 * Subscribes to Supabase Realtime notifications channel for the authenticated user (NFR-03).
 */
export function useRealtimeNotifications(): void {
  const user = useSessionStore((s) => s.user);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user?.id) return;

    const channel = supabaseBrowserClient
      .channel(`notifications:${user.id}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'notifications',
          filter: `user_id=eq.${user.id}`,
        },
        () => {
          void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.NOTIFICATIONS });
        },
      )
      .subscribe();

    return () => {
      void supabaseBrowserClient.removeChannel(channel);
    };
  }, [user?.id, queryClient]);
}

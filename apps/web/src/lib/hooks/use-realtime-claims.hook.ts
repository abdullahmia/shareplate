'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { supabaseBrowserClient } from '@/lib/config/supabase.config';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';
import { useSessionStore } from '@/lib/stores/session.store';

/**
 * Live claim and quantity updates (UC-04, NFR-03): refreshes claim and listing queries when
 * a claim the user may see changes (new claim for a Donor, accepted/declined for a Recipient)
 * or a listing's remaining quantity changes. Supabase Realtime applies the user's RLS, so
 * events only arrive for rows they can read. Queries also poll as a fallback.
 */
export function useRealtimeClaims(): void {
  const userId = useSessionStore((s) => s.user?.id);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;
    const token = localStorageService.getItem<string>(STORAGE_KEYS.ACCESS_TOKEN);
    if (!token) return;
    void supabaseBrowserClient.realtime.setAuth(token);

    // Coalesce bursts (an acceptance updates a claim and its listing) into one refetch
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CLAIMS });
        void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.LISTINGS });
      }, 300);
    };

    const channel = supabaseBrowserClient
      .channel(`claims-and-listings:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'claims' }, refresh)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'listings' }, refresh)
      .subscribe();

    return () => {
      clearTimeout(timer);
      void supabaseBrowserClient.removeChannel(channel);
    };
  }, [userId, queryClient]);
}

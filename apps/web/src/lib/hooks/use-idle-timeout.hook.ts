'use client';

import { INACTIVITY_LOGOUT_MS } from '@shareplate/common';
import { useEffect } from 'react';
import { useSessionStore } from '@/lib/stores/session.store';

/**
 * Signs users out after 30 minutes of inactivity (NFR-09).
 */
export function useIdleTimeout(timeoutMs: number = INACTIVITY_LOGOUT_MS, onIdle?: () => void): void {
  const isAuthenticated = useSessionStore((s) => s.isAuthenticated);
  const clearSession = useSessionStore((s) => s.clearSession);

  useEffect(() => {
    if (!isAuthenticated || typeof window === 'undefined') return;

    let timer: ReturnType<typeof setTimeout>;

    const resetTimer = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        clearSession();
        onIdle?.();
      }, timeoutMs);
    };

    const events = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'] as const;
    for (const evt of events) {
      window.addEventListener(evt, resetTimer, { passive: true });
    }

    resetTimer();

    return () => {
      clearTimeout(timer);
      for (const evt of events) {
        window.removeEventListener(evt, resetTimer);
      }
    };
  }, [isAuthenticated, clearSession, timeoutMs, onIdle]);
}

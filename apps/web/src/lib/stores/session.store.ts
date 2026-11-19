import type { AuthenticatedUser } from '@shareplate/common';
import { create } from 'zustand';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';

/**
 * Read by the route proxy (`proxy.ts`) to keep users out of other roles' pages before they
 * render. It only steers navigation; the API authorizes every request from the access token.
 */
export const ROLE_COOKIE = 'shareplate_role';

export interface SessionTokens {
  accessToken: string;
  refreshToken?: string | null;
}

export interface SessionState {
  user: AuthenticatedUser | null;
  isAuthenticated: boolean;
  setSession: (user: AuthenticatedUser, tokens?: SessionTokens) => void;
  clearSession: () => void;
}

function writeRoleCookie(role: string | null) {
  if (typeof document === 'undefined') return;
  document.cookie = role
    ? `${ROLE_COOKIE}=${encodeURIComponent(role)}; Path=/; SameSite=Lax`
    : `${ROLE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  isAuthenticated: false,
  setSession: (user, tokens) => {
    if (tokens) {
      localStorageService.setItem(STORAGE_KEYS.ACCESS_TOKEN, tokens.accessToken);
      if (tokens.refreshToken) {
        localStorageService.setItem(STORAGE_KEYS.REFRESH_TOKEN, tokens.refreshToken);
      }
    }
    writeRoleCookie(user.role);
    set({ user, isAuthenticated: true });
  },
  clearSession: () => {
    localStorageService.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorageService.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    writeRoleCookie(null);
    set({ user: null, isAuthenticated: false });
  },
}));

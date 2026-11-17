import type { AuthenticatedUser } from '@shareplate/common';
import { create } from 'zustand';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';

export interface SessionState {
  user: AuthenticatedUser | null;
  isAuthenticated: boolean;
  setSession: (user: AuthenticatedUser, accessToken?: string) => void;
  clearSession: () => void;
}

export const useSessionStore = create<SessionState>((set) => ({
  user: null,
  isAuthenticated: false,
  setSession: (user, accessToken) => {
    if (accessToken) {
      localStorageService.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
    }
    set({ user, isAuthenticated: true });
  },
  clearSession: () => {
    localStorageService.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
    localStorageService.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
    set({ user: null, isAuthenticated: false });
  },
}));

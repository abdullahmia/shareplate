import type { SupportedLocale } from '@shareplate/common';
import { create } from 'zustand';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';
import bnMessages from '@/messages/bn.json';
import enMessages from '@/messages/en.json';

export type Dictionary = typeof enMessages;

const dictionaries: Record<SupportedLocale, Dictionary> = {
  en: enMessages,
  bn: bnMessages,
};

export interface UiState {
  locale: SupportedLocale;
  dictionary: Dictionary;
  sidebarOpen: boolean;
  viewMode: 'list' | 'map';
  setLocale: (locale: SupportedLocale) => void;
  toggleLocale: () => void;
  setSidebarOpen: (open: boolean) => void;
  setViewMode: (mode: 'list' | 'map') => void;
}

export const useUiStore = create<UiState>((set, get) => ({
  locale: 'en',
  dictionary: dictionaries.en,
  sidebarOpen: false,
  viewMode: 'list',
  setLocale: (locale) => {
    localStorageService.setItem(STORAGE_KEYS.LOCALE, locale);
    set({ locale, dictionary: dictionaries[locale] });
  },
  toggleLocale: () => {
    const next: SupportedLocale = get().locale === 'en' ? 'bn' : 'en';
    localStorageService.setItem(STORAGE_KEYS.LOCALE, next);
    set({ locale: next, dictionary: dictionaries[next] });
  },
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setViewMode: (viewMode) => set({ viewMode }),
}));

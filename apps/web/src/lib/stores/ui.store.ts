import { SUPPORTED_LOCALES, type SupportedLocale } from '@shareplate/common';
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

const isSupportedLocale = (value: unknown): value is SupportedLocale =>
  typeof value === 'string' && (SUPPORTED_LOCALES as readonly string[]).includes(value);

export interface UiState {
  locale: SupportedLocale;
  dictionary: Dictionary;
  sidebarOpen: boolean;
  viewMode: 'list' | 'map';
  setLocale: (locale: SupportedLocale) => void;
  toggleLocale: () => void;
  /** Applies the language this browser chose last time, if any (UI-5). */
  hydrateLocale: () => void;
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
    get().setLocale(get().locale === 'en' ? 'bn' : 'en');
  },
  hydrateLocale: () => {
    const saved = localStorageService.getItem<string>(STORAGE_KEYS.LOCALE);
    if (isSupportedLocale(saved) && saved !== get().locale) {
      set({ locale: saved, dictionary: dictionaries[saved] });
    }
  },
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  setViewMode: (viewMode) => set({ viewMode }),
}));

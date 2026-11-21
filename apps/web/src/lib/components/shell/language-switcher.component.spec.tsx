import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { LanguageSwitcher } from './language-switcher.component';

describe('LanguageSwitcher (UI-5, NFR-21)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useUiStore.getState().setLocale('en');
  });

  it('switches locale and dictionary between English and Bangla without losing state', () => {
    render(<LanguageSwitcher />);

    expect(useUiStore.getState().dictionary.brand.name).toBe('Shareplat');
    expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'বাংলা' }));

    expect(useUiStore.getState().locale).toBe('bn');
    expect(useUiStore.getState().dictionary.brand.name).toBe('শেয়ারপ্ল্যাট');
    expect(screen.getByRole('button', { name: 'বাংলা' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('group', { name: 'ভাষা' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'English' }));
    expect(useUiStore.getState().locale).toBe('en');
  });

  it('remembers the choice and restores it on the next visit', () => {
    render(<LanguageSwitcher />);
    fireEvent.click(screen.getByRole('button', { name: 'বাংলা' }));
    expect(JSON.parse(window.localStorage.getItem(STORAGE_KEYS.LOCALE) ?? 'null')).toBe('bn');

    // A fresh page load starts in English until the saved language is applied
    act(() => {
      useUiStore.setState({ locale: 'en' });
      useUiStore.getState().hydrateLocale();
    });

    expect(useUiStore.getState().locale).toBe('bn');
    expect(useUiStore.getState().dictionary.home.statsKg).toBe('সংরক্ষিত খাবার (কেজি)');
  });

  it('ignores an unknown saved language', () => {
    window.localStorage.setItem(STORAGE_KEYS.LOCALE, JSON.stringify('fr'));
    useUiStore.getState().hydrateLocale();
    expect(useUiStore.getState().locale).toBe('en');
  });
});

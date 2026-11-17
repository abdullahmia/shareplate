import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useUiStore } from '@/lib/stores/ui.store';
import { LanguageSwitcher } from './language-switcher.component';

describe('LanguageSwitcher (UI-5, NFR-21)', () => {
  it('switches locale and dictionary between English and Bangla without losing state', () => {
    useUiStore.getState().setLocale('en');
    render(<LanguageSwitcher />);

    expect(useUiStore.getState().locale).toBe('en');
    expect(useUiStore.getState().dictionary.brand.name).toBe('Shareplat');

    const btn = screen.getByRole('button');
    fireEvent.click(btn);

    expect(useUiStore.getState().locale).toBe('bn');
    expect(useUiStore.getState().dictionary.brand.name).toBe('শেয়ারপ্ল্যাট');
  });
});

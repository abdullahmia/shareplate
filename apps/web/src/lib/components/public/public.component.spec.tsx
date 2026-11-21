import { QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/lib/config/query-client.config';
import { useUiStore } from '@/lib/stores/ui.store';
import bn from '@/messages/bn.json';
import en from '@/messages/en.json';
import { FoodSafetyChecklist } from '../food-safety/food-safety-checklist.component';
import { ContactForm } from './contact-form.component';
import { FaqPage, matchesFaq } from './faq-page.component';
import { HowItWorksPage } from './how-it-works-page.component';
import { LegalPage } from './legal-page.component';
import { PublicHeader } from './public-header.component';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/about',
  useSearchParams: () => new URLSearchParams(),
}));

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const switchTo = (locale: 'en' | 'bn') => act(() => useUiStore.getState().setLocale(locale));

describe('Public pages (FR-58, UI-5, NFR-16)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useUiStore.getState().setLocale('en');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('<PublicHeader />', () => {
    it('links to the public pages, marks the current one and switches language in place', () => {
      render(<PublicHeader />);

      const nav = screen.getByRole('navigation', { name: 'Main' });
      expect(within(nav).getByRole('link', { name: 'About' })).toHaveAttribute('aria-current', 'page');
      expect(within(nav).getByRole('link', { name: 'Food safety' })).toHaveAttribute('href', '/food-safety');

      fireEvent.click(screen.getByRole('button', { name: 'বাংলা' }));

      expect(within(nav).getByRole('link', { name: 'আমাদের সম্পর্কে' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: bn.nav.register })).toBeInTheDocument();
    });

    it('opens the mobile drawer as a dialog and closes it with Escape (UI-1)', () => {
      render(<PublicHeader />);
      const menuButton = screen.getByRole('button', { name: 'Open menu' });

      fireEvent.click(menuButton);
      const drawer = screen.getByRole('dialog', { name: 'Menu' });
      expect(within(drawer).getByRole('link', { name: 'Contact' })).toBeInTheDocument();
      expect(within(drawer).getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
      expect(within(drawer).getByRole('button', { name: 'Close menu' })).toHaveFocus();

      fireEvent.keyDown(document, { key: 'Escape' });
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      expect(menuButton).toHaveFocus();
    });
  });

  describe('<FoodSafetyChecklist /> (NFR-22)', () => {
    it('shows the same rules on the page and in the listing wizard, in both languages', () => {
      const { unmount } = render(<FoodSafetyChecklist />);
      expect(screen.getByRole('heading', { name: en.foodSafety.checklistHeading })).toBeInTheDocument();
      expect(screen.getAllByRole('listitem')).toHaveLength(en.foodSafety.checklist.rules.length);
      unmount();

      render(
        <FoodSafetyChecklist variant="compact">
          <label>
            <input type="checkbox" /> confirm
          </label>
        </FoodSafetyChecklist>,
      );
      expect(screen.getByRole('heading', { name: 'Food safety guidelines' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /Read the full guidelines/ })).toHaveAttribute('href', '/food-safety');
      expect(screen.getByRole('checkbox')).toBeInTheDocument();

      switchTo('bn');
      expect(screen.getByRole('heading', { name: bn.foodSafety.checklist.title })).toBeInTheDocument();
      expect(screen.getByText(bn.foodSafety.checklist.rules[0]!)).toBeInTheDocument();
    });
  });

  describe('<HowItWorksPage />', () => {
    it('shows the donor walkthrough first and switches tabs with the arrow keys', () => {
      render(<HowItWorksPage />);

      const donorTab = screen.getByRole('tab', { name: 'For donors' });
      expect(donorTab).toHaveAttribute('aria-selected', 'true');
      const panel = screen.getByRole('tabpanel');
      expect(panel).toHaveAttribute('aria-labelledby', donorTab.id);
      expect(within(panel).getByRole('heading', { name: en.howItWorks.donorSteps[2]!.title })).toBeInTheDocument();

      fireEvent.keyDown(donorTab, { key: 'ArrowRight' });

      const recipientTab = screen.getByRole('tab', { name: 'For recipient organizations' });
      expect(recipientTab).toHaveAttribute('aria-selected', 'true');
      expect(recipientTab).toHaveFocus();
      expect(screen.getByRole('heading', { name: 'Verify your organization' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: en.home.recipientCta })).toHaveAttribute('href', '/register?role=recipient');
      expect(window.location.search).toBe('?role=recipient');
    });
  });

  describe('<FaqPage />', () => {
    it('filters questions by search text and topic', () => {
      render(<FaqPage />);
      expect(screen.getAllByRole('group').length).toBeGreaterThan(0);

      fireEvent.change(screen.getByRole('searchbox', { name: 'Search questions' }), {
        target: { value: 'documents' },
      });
      expect(screen.getByText('What documents does my organization need?')).toBeVisible();
      expect(screen.queryByText('What is Shareplat?')).not.toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent(/Showing \d+ of \d+ questions/);

      fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'zzzz-no-match' } });
      expect(screen.getByText(en.faq.noResults)).toBeInTheDocument();

      fireEvent.change(screen.getByRole('searchbox'), { target: { value: '' } });
      fireEvent.click(screen.getByRole('button', { name: 'Food safety' }));
      expect(screen.getByRole('heading', { level: 2, name: 'Food safety' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { level: 2, name: 'General' })).not.toBeInTheDocument();
    });

    it('searches the Bangla text when Bangla is active', () => {
      const item = bn.faq.items.find((faqItem) => faqItem.category === 'verification')!;
      expect(matchesFaq(item, 'কাগজপত্র')).toBe(true);
      expect(matchesFaq(item, 'xyz')).toBe(false);
    });
  });

  describe('<LegalPage />', () => {
    it('shows the Terms version, the food-safety liability statement and a localized date', () => {
      render(<LegalPage document="terms" />);

      expect(screen.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeInTheDocument();
      expect(screen.getByText(/Version 1\.0 · Effective November 21, 2026/)).toBeInTheDocument();
      expect(
        screen.getByText(
          'Shareplat facilitates donation coordination but does not itself inspect or guarantee food; donors remain responsible for food safety.',
        ),
      ).toBeInTheDocument();

      switchTo('bn');
      expect(screen.getByRole('heading', { level: 1, name: bn.terms.title })).toBeInTheDocument();
      expect(screen.getByText(/সংস্করণ 1\.0 · কার্যকর ২১ নভেম্বর, ২০২৬/)).toBeInTheDocument();
    });
  });

  describe('<ContactForm />', () => {
    const fill = () => {
      fireEvent.input(screen.getByLabelText(/Your name/), { target: { value: 'Rahima Akter' } });
      fireEvent.input(screen.getByLabelText(/Email address/), { target: { value: 'rahima@example.com' } });
      fireEvent.input(screen.getByLabelText(/Subject/), { target: { value: 'Partnering with you' } });
      fireEvent.input(screen.getByLabelText(/^Message/), {
        target: { value: 'We run a community kitchen and want to collect food.' },
      });
    };

    it('shows localized field errors and sends nothing while the form is invalid', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<ContactForm />);

      fireEvent.input(screen.getByLabelText(/Email address/), { target: { value: 'not-an-email' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

      expect(await screen.findByText(en.contact.errors.email)).toBeInTheDocument();
      expect(screen.getByText(en.contact.errors.name)).toBeInTheDocument();
      expect(screen.getByLabelText(/Email address/)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText(/Email address/)).toHaveAccessibleDescription(en.contact.errors.email);
      expect(fetchMock).not.toHaveBeenCalled();

      switchTo('bn');
      expect(screen.getByText(bn.contact.errors.email)).toBeInTheDocument();
    });

    it('posts a valid message and confirms it was sent', async () => {
      const fetchMock = vi.fn(async () => jsonResponse({ id: 'inquiry-1', createdAt: '2026-11-21T08:00:00Z' }, 201));
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<ContactForm />);

      fill();
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

      expect(await screen.findByText(en.contact.success)).toBeInTheDocument();
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toMatch(/\/public\/contact$/);
      expect(init.method).toBe('POST');
      expect(JSON.parse(String(init.body))).toMatchObject({ name: 'Rahima Akter', email: 'rahima@example.com' });
      await waitFor(() => expect(screen.getByLabelText(/Your name/)).toHaveValue(''));
    });

    it('explains the rate limit on 429 Too Many Requests', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          jsonResponse(
            { success: false, statusCode: 429, errorCode: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests', timestamp: '' },
            429,
          ),
        ),
      );
      renderWithClient(<ContactForm />);

      fill();
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

      expect(await screen.findByText(en.contact.errors.rateLimited)).toBeInTheDocument();
    });
  });
});

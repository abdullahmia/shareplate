import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/lib/config/query-client.config';
import { useSessionStore } from '@/lib/stores/session.store';
import type { MyImpact, PublicImpactStats } from '@/lib/types/impact.types';
import { formatNumber } from '@/lib/utils/number.utils';
import { dhakaToday } from './donation-summary-download.component';
import { ImpactDashboardPage } from './impact-dashboard-page.component';
import { niceScale } from './monthly-impact-chart.component';
import { PublicImpactBanner } from './public-impact-banner.component';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/impact',
  useSearchParams: () => new URLSearchParams(),
}));

const RECIPIENT_ID = '22222222-2222-4222-8222-222222222222';

function myImpact(overrides: Partial<MyImpact> = {}): MyImpact {
  return {
    role: 'donor',
    range: { from: null, to: null },
    totalMeals: 1249.5,
    totalKg: 480.25,
    totalHandovers: 31,
    monthly: [
      { month: '2026-10', meals: 0, kg: 0, handovers: 0 },
      { month: '2026-11', meals: 49, kg: 18, handovers: 2 },
    ],
    history: {
      items: [
        {
          id: 'ledger-1',
          claimId: '66666666-6666-4666-8666-666666666666',
          listingId: 'listing-1',
          completedAt: '2026-11-20T08:00:00.000Z',
          listingTitle: 'Chicken biryani',
          category: { nameEn: 'Cooked Meals', nameBn: 'রান্না করা খাবার' },
          quantity: 10,
          unit: { code: 'kg', nameEn: 'Kilograms (kg)', nameBn: 'কিলোগ্রাম' },
          estimatedMeals: 25,
          estimatedKg: 10,
          counterparty: { userId: RECIPIENT_ID, name: 'Asha Shelter', registrationNumber: 'NGO-1234' },
        },
      ],
      meta: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
    },
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

function signInAs(role: 'donor' | 'recipient' | 'admin') {
  useSessionStore.setState({ user: { id: 'user-1', name: 'Test', role, status: 'active', language: 'en' }, isAuthenticated: true });
}

/** Stubs fetch: `/impact/me` answers `impact`, the receipt answers a PDF blob. */
function stubApi(impact: MyImpact) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('/impact/me/receipt.pdf')) {
      return new Response(new Blob(['%PDF-1.3'], { type: 'application/pdf' }), { status: 200 });
    }
    if (url.includes('/impact/me')) return jsonResponse(impact);
    return jsonResponse({ message: 'not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:summary'), revokeObjectURL: vi.fn() }));
});

afterEach(() => {
  // Unmount before resetting the session so no update lands on a mounted page
  cleanup();
  vi.unstubAllGlobals();
  useSessionStore.setState({ user: null, isAuthenticated: false });
  window.localStorage.clear();
});

describe('Spec 09 Frontend Tests', () => {
  describe('Number and axis helpers', () => {
    it('picks clean axis steps that cover the peak', () => {
      expect(niceScale(49)).toEqual({ top: 80, step: 20 });
      expect(niceScale(1000)).toEqual({ top: 1000, step: 250 });
      expect(niceScale(0)).toEqual({ top: 4, step: 1 });
    });

    it('formats with Bangla digits in Bangla', () => {
      expect(formatNumber(1249.5, 'en')).toBe('1,250');
      expect(formatNumber(25, 'bn')).toBe('২৫');
    });
  });

  describe('<PublicImpactBanner /> (FR-52)', () => {
    it('shows the four live platform totals', async () => {
      const stats: PublicImpactStats = { totalMealsShared: 12500.75, totalKgSaved: 4800.5, totalHandovers: 640, activeRecipientOrgs: 12 };
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(stats)));
      renderWithClient(<PublicImpactBanner />);

      const banner = screen.getByRole('region', { name: 'Shared on Shareplat so far' });
      expect(await within(banner).findByText('12,501')).toBeInTheDocument();
      expect(within(banner).getByText('4,801')).toBeInTheDocument();
      expect(within(banner).getByText('640')).toBeInTheDocument();
      expect(within(banner).getByText('12')).toBeInTheDocument();
    });
  });

  describe('<ImpactDashboardPage /> (FR-49, FR-51)', () => {
    it('shows a donor’s totals, monthly chart and handover history', async () => {
      signInAs('donor');
      stubApi(myImpact());
      renderWithClient(<ImpactDashboardPage />);

      const totals = await screen.findByRole('region', { name: 'Impact totals' });
      expect(within(totals).getByText('Meals shared')).toBeInTheDocument();
      expect(within(totals).getByText('1,250')).toBeInTheDocument();
      expect(within(totals).getByText('480.3')).toBeInTheDocument();
      expect(within(totals).getByText('31')).toBeInTheDocument();

      // Each month is reachable by keyboard and described in full
      expect(screen.getByRole('button', { name: 'November 2026: 49 meals, 18 kg, 2 handovers' })).toBeInTheDocument();
      fireEvent.focus(screen.getByRole('button', { name: /November 2026/ }));
      expect(screen.getByRole('tooltip')).toHaveTextContent('49 meals');

      fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
      expect(screen.getByRole('table', { name: 'Meals shared per month' })).toHaveTextContent('October 2026');

      const history = screen.getByRole('table', { name: 'Completed handovers' });
      expect(within(history).getByText('Recipient organization')).toBeInTheDocument();
      expect(within(history).getByRole('link', { name: 'Asha Shelter' })).toHaveAttribute('href', `/users/${RECIPIENT_ID}`);
      expect(within(history).getByText('Reg. No. NGO-1234')).toBeInTheDocument();
      expect(within(history).getByText('10 Kilograms (kg)')).toBeInTheDocument();
    });

    it('filters by period and refuses a reversed range', async () => {
      signInAs('donor');
      const fetchMock = stubApi(myImpact());
      renderWithClient(<ImpactDashboardPage />);
      await screen.findByRole('region', { name: 'Impact totals' });

      fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-01-01' } });
      await waitFor(() => expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('from=2026-01-01'))).toBe(true));

      const before = fetchMock.mock.calls.length;
      fireEvent.change(screen.getByLabelText('To'), { target: { value: '2025-12-31' } });
      expect(await screen.findByText('The end date must be on or after the start date.')).toBeInTheDocument();
      expect(fetchMock.mock.calls.length).toBe(before);

      fireEvent.click(screen.getByRole('button', { name: 'Show all time' }));
      expect(screen.getByLabelText('From')).toHaveValue('');
    });

    it('downloads the donation summary PDF for the chosen dates', async () => {
      signInAs('donor');
      const fetchMock = stubApi(myImpact());
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
      renderWithClient(<ImpactDashboardPage />);
      await screen.findByRole('region', { name: 'Impact totals' });

      expect(screen.getByLabelText('Summary from')).toHaveValue(`${dhakaToday().slice(0, 4)}-01-01`);
      fireEvent.change(screen.getByLabelText('Summary from'), { target: { value: '2026-01-01' } });
      fireEvent.change(screen.getByLabelText('Summary to'), { target: { value: '2026-12-31' } });
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF summary' }));

      expect(await screen.findByText('Your donation summary has been downloaded.')).toBeInTheDocument();
      const call = fetchMock.mock.calls.find((c) => String(c[0]).includes('/impact/me/receipt.pdf'))!;
      expect(String(call[0])).toContain('from=2026-01-01&to=2026-12-31');
      expect(click).toHaveBeenCalled();
      click.mockRestore();
    });

    it('rejects a summary period longer than a year before calling the API', async () => {
      signInAs('donor');
      const fetchMock = stubApi(myImpact());
      renderWithClient(<ImpactDashboardPage />);
      await screen.findByRole('region', { name: 'Impact totals' });

      fireEvent.change(screen.getByLabelText('Summary from'), { target: { value: '2025-01-01' } });
      fireEvent.change(screen.getByLabelText('Summary to'), { target: { value: '2026-06-30' } });
      fireEvent.click(screen.getByRole('button', { name: 'Download PDF summary' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('A summary can cover at most 366 days');
      expect(fetchMock.mock.calls.some((c) => String(c[0]).includes('receipt.pdf'))).toBe(false);
    });

    it('shows recipients what they received, without the donor PDF', async () => {
      signInAs('recipient');
      stubApi(
        myImpact({
          role: 'recipient',
          history: {
            items: [
              {
                ...myImpact().history.items[0]!,
                counterparty: { userId: 'donor-1', name: 'Kacchi Bhai Ltd', registrationNumber: null },
              },
            ],
            meta: { page: 1, limit: 10, totalItems: 1, totalPages: 1 },
          },
        }),
      );
      renderWithClient(<ImpactDashboardPage />);

      const totals = await screen.findByRole('region', { name: 'Impact totals' });
      expect(within(totals).getByText('Meals received')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Download PDF summary' })).not.toBeInTheDocument();
      expect(within(screen.getByRole('table', { name: 'Completed handovers' })).getByText('Donor')).toBeInTheDocument();
    });

    it('tells admins the page is for Donors and Recipients', () => {
      signInAs('admin');
      const fetchMock = stubApi(myImpact());
      renderWithClient(<ImpactDashboardPage />);
      expect(screen.getByText('Impact history is for Donors and Recipients')).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });
  });
});

import { QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminDashboard } from '@/lib/components/dashboard/admin-dashboard.component';
import { createQueryClient } from '@/lib/config/query-client.config';
import { useSessionStore } from '@/lib/stores/session.store';
import type { AdminAnalytics, AdminReferenceData, AdminUserDetail, AuditLogEntry } from '@/lib/types/admin.types';
import { dhakaToday, shiftCalendarDate } from '@/lib/utils/date.utils';
import { AuditLogExplorer } from './audit-log-explorer.component';
import { ListingModeration } from './listing-moderation.component';
import { ReferenceDataManager } from './reference-data-manager.component';
import { UserDirectory } from './user-directory.component';

const searchParams = { value: new URLSearchParams() };
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/admin',
  useSearchParams: () => searchParams.value,
}));

const USER_ID = '22222222-2222-4222-8222-222222222222';
const AREA_ID = '77777777-7777-4777-8777-777777777777';
const LISTING_ID = '55555555-5555-4555-8555-555555555555';

const page = <T,>(items: T[]) => ({ items, meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 } });

function analytics(overrides: Partial<AdminAnalytics> = {}): AdminAnalytics {
  return {
    range: { from: '2026-10-23', to: '2026-11-21', areaId: null, areaName: null, bucket: 'day' },
    totalListings: 120,
    totalClaims: 95,
    completedHandovers: 70,
    expiredListings: 9,
    completionRatePct: 62.5,
    listingsClaimed: 80,
    avgTimeToClaimMinutes: 22.4,
    timeToClaimTargetMinutes: 30,
    claimedWithinTargetPct: 71.3,
    activeDonors: 18,
    activeRecipients: 11,
    activeUsers: 29,
    totalMealsShared: 4210.5,
    totalKgSaved: 1630.2,
    series: [
      { period: '2026-11-20', listings: 4, claims: 3, completedHandovers: 2, meals: 50 },
      { period: '2026-11-21', listings: 6, claims: 5, completedHandovers: 4, meals: 75 },
    ],
    queues: { pendingVerifications: 3, openReports: 5, priorityReports: 2 },
    ...overrides,
  };
}

function userDetail(overrides: Partial<AdminUserDetail> = {}): AdminUserDetail {
  return {
    id: USER_ID,
    name: 'Asha Shelter',
    email: 'asha@example.com',
    phone: null,
    role: 'recipient',
    donorType: null,
    status: 'active',
    anonymized: false,
    createdAt: '2026-10-01T04:00:00.000Z',
    organizationName: 'Asha Shelter',
    organizationStatus: 'approved',
    openReports: 1,
    language: 'en',
    lockedUntil: null,
    deletionRequestedAt: null,
    organization: {
      id: 'org-1',
      name: 'Asha Shelter',
      role: 'recipient',
      type: 'shelter',
      registrationNumber: 'NGO-1234',
      verificationStatus: 'approved',
      areaName: 'Mirpur',
    },
    stats: {
      listingsTotal: 0,
      listingsActive: 0,
      claimsTotal: 12,
      claimsOpen: 1,
      completedHandovers: 9,
      averageRating: 4.6,
      ratingCount: 7,
      reportsFiled: 0,
      reportsAgainst: 2,
    },
    recentReports: [],
    recentActions: [],
    ...overrides,
  };
}

const referenceData: AdminReferenceData = {
  categories: [
    { id: 'cat-1', slug: 'cooked-meals', nameEn: 'Cooked Meals', nameBn: 'রান্না করা খাবার', icon: null, sortOrder: 1, isActive: true, usageCount: 14, createdAt: '' },
  ],
  allergens: [],
  units: [
    { id: 'unit-1', code: 'kg', nameEn: 'Kilograms (kg)', nameBn: 'কিলোগ্রাম', mealsPerUnit: 2.5, kgPerUnit: 1, isActive: true, usageCount: 30, createdAt: '', updatedAt: '' },
  ],
  areas: [],
};

const auditEntry: AuditLogEntry = {
  id: 'log-1',
  actor: { id: 'admin-1', name: 'Nadia Admin', email: 'nadia@example.com' },
  action: 'refdata.update',
  targetType: 'reference_data',
  targetId: 'unit-1',
  targetLabel: 'Kilograms (kg)',
  reason: null,
  metadata: { type: 'units', label: 'Kilograms (kg)', before: { mealsPerUnit: 2.5 }, after: { mealsPerUnit: 3 } },
  ipAddress: '203.0.113.9',
  createdAt: '2026-11-21T04:00:00.000Z',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

type Route = (url: string, init: RequestInit) => Response | undefined;

/** Stubs fetch: the first matching route answers; everything else is 404. */
function stubApi(...routes: Route[]) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = String(input);
    for (const route of routes) {
      const response = route(url, init);
      if (response) return response;
    }
    if (url.includes('/reference-data')) {
      return json({ categories: [], allergenTags: [], units: [], areas: [{ id: AREA_ID, slug: 'mirpur', city: 'Dhaka', nameEn: 'Mirpur', nameBn: 'মিরপুর', lat: 23.8, lng: 90.3 }] });
    }
    return json({ message: 'not found' }, 404);
  });
  vi.stubGlobal('fetch', fetchMock);
  const calls = (fragment: string, method = 'GET') =>
    fetchMock.mock.calls.filter((c) => String(c[0]).includes(fragment) && ((c[1] as RequestInit | undefined)?.method ?? 'GET') === method);
  const bodyOf = (fragment: string, method: string) => JSON.parse(String((calls(fragment, method)[0]![1] as RequestInit).body));
  return { fetchMock, calls, bodyOf };
}

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  searchParams.value = new URLSearchParams();
  useSessionStore.setState({
    user: { id: 'admin-1', name: 'Nadia Admin', role: 'admin', status: 'active', language: 'en' },
    isAuthenticated: true,
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  useSessionStore.setState({ user: null, isAuthenticated: false });
  window.localStorage.clear();
});

describe('Spec 10 Frontend Tests', () => {
  describe('Analytics dashboard (FR-55)', () => {
    it('shows platform health, the time-to-claim target and the waiting queues', async () => {
      stubApi((url) => (url.includes('/admin/analytics') ? json(analytics()) : undefined));
      renderWithClient(<AdminDashboard />);

      const health = await screen.findByRole('region', { name: 'Platform health' });
      expect(within(health).getByText('120')).toBeInTheDocument();
      expect(within(health).getByText('62.5')).toBeInTheDocument();
      expect(within(health).getByText('22.4')).toBeInTheDocument();
      expect(within(health).getByText('Within the 30-minute target')).toBeInTheDocument();
      expect(within(health).getByText('4,211')).toBeInTheDocument();

      const queues = screen.getByRole('region', { name: 'Waiting for action' });
      expect(within(queues).getByRole('link', { name: /Pending organization verifications/ })).toHaveAttribute('href', '/admin/verifications');
      expect(within(queues).getByText('2 food safety reports first')).toBeInTheDocument();

      // The chart switches metric and has a table view
      fireEvent.click(screen.getByRole('tab', { name: 'Claims' }));
      expect(screen.getByRole('heading', { name: 'Claims per day' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Show as table' }));
      expect(screen.getByRole('table', { name: 'Claims per day' })).toHaveTextContent('21 Nov 2026');
    });

    it('flags an average above target with words, not colour alone', async () => {
      stubApi((url) => (url.includes('/admin/analytics') ? json(analytics({ avgTimeToClaimMinutes: 41 })) : undefined));
      renderWithClient(<AdminDashboard />);
      expect(await screen.findByText('Above the 30-minute target')).toBeInTheDocument();
    });

    it('filters by period and area', async () => {
      const api = stubApi((url) => (url.includes('/admin/analytics') ? json(analytics()) : undefined));
      renderWithClient(<AdminDashboard />);
      await screen.findByRole('region', { name: 'Platform health' });

      const today = dhakaToday();
      expect(String(api.calls('/admin/analytics')[0]![0])).toContain(`from=${shiftCalendarDate(today, -29)}&to=${today}`);

      fireEvent.click(screen.getByRole('tab', { name: 'Last 7 days' }));
      await waitFor(() => expect(api.calls(`from=${shiftCalendarDate(today, -6)}`)).toHaveLength(1));

      await screen.findByRole('option', { name: 'Mirpur' });
      fireEvent.change(screen.getByLabelText('Filter by area'), { target: { value: AREA_ID } });
      await waitFor(() => expect(api.calls(`areaId=${AREA_ID}`)).toHaveLength(1));

      fireEvent.click(screen.getByRole('tab', { name: 'Custom' }));
      fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-01' } });
      fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-01' } });
      expect(await screen.findByText('Choose a start date on or before the end date.')).toBeInTheDocument();
    });
  });

  describe('User console (FR-53)', () => {
    it('searches users and opens the moderation drawer', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const api = stubApi(
        (url) => (url.includes(`/admin/users/${USER_ID}`) ? json(userDetail()) : undefined),
        (url) => (url.includes('/admin/users') ? json(page([userDetail()])) : undefined),
      );
      renderWithClient(<UserDirectory />);
      expect(await screen.findByRole('button', { name: 'Asha Shelter' })).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Search name, email, phone or organization'), { target: { value: 'asha' } });
      await act(() => vi.advanceTimersByTimeAsync(350));
      await waitFor(() => expect(api.calls('q=asha')).toHaveLength(1));

      fireEvent.click(screen.getByRole('button', { name: 'View Asha Shelter' }));
      const drawer = await screen.findByRole('dialog', { name: 'Asha Shelter' });
      expect(within(drawer).getByText('Reg. No. NGO-1234 · Mirpur')).toBeInTheDocument();
      expect(within(drawer).getByText('4.6 / 5 (7)')).toBeInTheDocument();
      expect(within(drawer).getByRole('link', { name: 'Full audit trail' })).toHaveAttribute('href', `/admin/audit-logs?targetId=${USER_ID}`);
    });

    it('requires a reason to suspend, then suspends or bans', async () => {
      searchParams.value = new URLSearchParams({ userId: USER_ID });
      const api = stubApi(
        (url, init) => (url.endsWith('/suspend') && init.method === 'POST' ? json(userDetail({ status: 'banned' })) : undefined),
        (url) => (url.includes(`/admin/users/${USER_ID}`) ? json(userDetail()) : undefined),
        (url) => (url.includes('/admin/users') ? json(page([userDetail()])) : undefined),
      );
      renderWithClient(<UserDirectory />);

      fireEvent.click(await screen.findByRole('button', { name: 'Suspend or ban' }));
      const dialog = screen.getByRole('dialog', { name: 'Suspend Asha Shelter?' });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Suspend account' }));
      expect(await within(dialog).findByText('Reason must be at least 5 characters')).toBeInTheDocument();
      expect(api.calls('/suspend', 'POST')).toHaveLength(0);

      fireEvent.click(within(dialog).getByLabelText(/Ban/));
      fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Repeated no-shows at pickups' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Ban account' }));
      await waitFor(() => expect(api.calls('/suspend', 'POST')).toHaveLength(1));
      expect(api.bodyOf('/suspend', 'POST')).toEqual({ reason: 'Repeated no-shows at pickups', status: 'banned' });
    });

    it('offers reactivation for a suspended account', async () => {
      searchParams.value = new URLSearchParams({ userId: USER_ID });
      const api = stubApi(
        (url, init) => (url.endsWith('/reactivate') && init.method === 'POST' ? json(userDetail()) : undefined),
        (url) => (url.includes(`/admin/users/${USER_ID}`) ? json(userDetail({ status: 'suspended' })) : undefined),
        (url) => (url.includes('/admin/users') ? json(page([])) : undefined),
      );
      renderWithClient(<UserDirectory />);

      fireEvent.click(await screen.findByRole('button', { name: 'Reactivate account' }));
      const dialog = screen.getByRole('dialog', { name: 'Reactivate Asha Shelter?' });
      fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Appeal accepted after call' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Reactivate account' }));
      await waitFor(() => expect(api.bodyOf('/reactivate', 'POST')).toEqual({ reason: 'Appeal accepted after call' }));
    });
  });

  describe('Listing moderation (FR-54)', () => {
    it('removes a listing only with a reason', async () => {
      const listing = {
        id: LISTING_ID,
        title: 'Chicken biryani',
        status: 'listed',
        donor: { id: 'donor-1', name: 'Kacchi Bhai', status: 'active' },
        categoryName: 'Cooked Meals',
        area: { id: AREA_ID, nameEn: 'Mirpur' },
        quantity: 10,
        remainingQuantity: 6,
        unitName: 'Kilograms (kg)',
        expiresAt: '2026-11-21T10:00:00.000Z',
        createdAt: '2026-11-21T04:00:00.000Z',
        openClaims: 2,
        completedClaims: 0,
        openReports: 1,
      };
      const api = stubApi(
        (url, init) => (url.includes(`/admin/listings/${LISTING_ID}`) && init.method === 'DELETE' ? json({ id: LISTING_ID }) : undefined),
        (url) => (url.includes('/admin/listings') ? json(page([listing])) : undefined),
      );
      renderWithClient(<ListingModeration />);

      expect(await screen.findByRole('link', { name: 'Edit Chicken biryani' })).toHaveAttribute('href', `/listings/${LISTING_ID}/edit`);
      fireEvent.click(screen.getByRole('button', { name: 'Remove Chicken biryani' }));
      const dialog = screen.getByRole('dialog', { name: 'Remove this listing?' });
      expect(within(dialog).getByText('2 open claims will be cancelled and the recipients notified.')).toBeInTheDocument();

      fireEvent.click(within(dialog).getByRole('button', { name: 'Remove listing' }));
      expect(await within(dialog).findByText('Reason must be at least 5 characters')).toBeInTheDocument();

      fireEvent.change(within(dialog).getByLabelText(/Reason/), { target: { value: 'Photos show unsafe storage' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Remove listing' }));
      await waitFor(() => expect(api.bodyOf(`/admin/listings/${LISTING_ID}`, 'DELETE')).toEqual({ reason: 'Photos show unsafe storage' }));
    });
  });

  describe('Reference data (FR-57, NFR-19)', () => {
    it('adds a bilingual category with a slug from its name', async () => {
      const api = stubApi(
        (url, init) =>
          url.endsWith('/admin/reference-data/categories') && init.method === 'POST'
            ? json({ ...referenceData.categories[0], id: 'cat-2', slug: 'street-food' }, 201)
            : undefined,
        (url) => (url.endsWith('/admin/reference-data') ? json(referenceData) : undefined),
      );
      renderWithClient(<ReferenceDataManager />);
      expect(await screen.findByText('Cooked Meals')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: /Add food category/ }));
      const dialog = screen.getByRole('dialog', { name: 'Add food category' });
      fireEvent.change(within(dialog).getByLabelText('Name (English)'), { target: { value: 'Street Food & Snacks' } });
      fireEvent.change(within(dialog).getByLabelText('Name (Bangla)'), { target: { value: 'স্ট্রিট ফুড' } });
      expect(within(dialog).getByLabelText('Slug')).toHaveValue('street-food-snacks');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Add food category' }));

      await waitFor(() =>
        expect(api.bodyOf('/admin/reference-data/categories', 'POST')).toEqual({
          nameEn: 'Street Food & Snacks',
          nameBn: 'স্ট্রিট ফুড',
          slug: 'street-food-snacks',
          icon: null,
          sortOrder: 0,
          isActive: true,
        }),
      );
    });

    it('shows a duplicate slug on its field', async () => {
      stubApi(
        (url, init) =>
          url.endsWith('/admin/reference-data/categories') && init.method === 'POST'
            ? json({ statusCode: 409, errorCode: 'CONFLICT', message: 'This slug is already used', details: { slug: ['This slug is already used'] } }, 409)
            : undefined,
        (url) => (url.endsWith('/admin/reference-data') ? json(referenceData) : undefined),
      );
      renderWithClient(<ReferenceDataManager />);
      fireEvent.click(await screen.findByRole('button', { name: /Add food category/ }));
      const dialog = screen.getByRole('dialog', { name: 'Add food category' });
      fireEvent.change(within(dialog).getByLabelText('Name (English)'), { target: { value: 'Cooked Meals' } });
      fireEvent.change(within(dialog).getByLabelText('Name (Bangla)'), { target: { value: 'খাবার' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Add food category' }));
      expect(await within(dialog).findAllByText('This slug is already used')).toHaveLength(2);
    });

    it('sends only the changed conversion rate, explaining it applies to new handovers', async () => {
      const api = stubApi(
        (url, init) => (url.endsWith('/admin/reference-data/units/unit-1') && init.method === 'PATCH' ? json(referenceData.units[0]) : undefined),
        (url) => (url.endsWith('/admin/reference-data') ? json(referenceData) : undefined),
      );
      renderWithClient(<ReferenceDataManager />);
      await screen.findByText('Cooked Meals');
      fireEvent.click(screen.getByRole('tab', { name: 'Units & Meal Conversion' }));
      fireEvent.click(screen.getByRole('button', { name: 'Edit Kilograms (kg)' }));

      const dialog = screen.getByRole('dialog', { name: 'Edit unit' });
      expect(dialog).toHaveTextContent('New conversion rates apply to handovers confirmed after saving.');
      expect(dialog).toHaveTextContent('Used by 30 listings.');
      fireEvent.change(within(dialog).getByLabelText('Meals per unit'), { target: { value: '3' } });
      fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(api.bodyOf('/units/unit-1', 'PATCH')).toEqual({ mealsPerUnit: 3 }));
    });
  });

  describe('Audit log explorer (FR-56)', () => {
    it('lists entries with an expandable before/after diff and filters by action', async () => {
      const api = stubApi(
        (url) => (url.includes('/admin/audit-logs') ? json(page([auditEntry])) : undefined),
        (url) => (url.includes('/admin/users') ? json(page([])) : undefined),
      );
      renderWithClient(<AuditLogExplorer />);

      const table = await screen.findByRole('table', { name: 'Audit log entries' });
      expect(within(table).getByText('Reference item changed')).toBeInTheDocument();
      expect(within(table).getByRole('link', { name: 'Kilograms (kg)' })).toHaveAttribute('href', '/admin/reference-data');

      fireEvent.click(within(table).getByRole('button', { name: 'Show details for Reference item changed' }));
      const diff = screen.getByRole('table', { name: 'Changes' });
      expect(within(diff).getByRole('rowheader', { name: 'Meals per unit' })).toBeInTheDocument();
      expect(within(diff).getByText('2.5')).toBeInTheDocument();
      expect(within(diff).getByText('3')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText('Filter by action'), { target: { value: 'user.suspend' } });
      await waitFor(() => expect(api.calls('action=user.suspend')).toHaveLength(1));
    });

    it('opens scoped to one record from a link', async () => {
      searchParams.value = new URLSearchParams({ targetId: USER_ID });
      const api = stubApi(
        (url) => (url.includes('/admin/audit-logs') ? json(page([])) : undefined),
        (url) => (url.includes('/admin/users') ? json(page([])) : undefined),
      );
      renderWithClient(<AuditLogExplorer />);
      expect(await screen.findByText('Showing entries for one record only.')).toBeInTheDocument();
      expect(String(api.calls('/admin/audit-logs')[0]![0])).toContain(`targetId=${USER_ID}`);
    });
  });
});

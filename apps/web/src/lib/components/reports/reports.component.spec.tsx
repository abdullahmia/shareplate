import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportReview } from '@/lib/components/admin/report-review.component';
import { PublicProfileCard } from '@/lib/components/profile/public-profile-card.component';
import { RatingSummary } from '@/lib/components/profile/rating-summary.component';
import { apiRequest } from '@/lib/config/api.config';
import { createQueryClient } from '@/lib/config/query-client.config';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { useSessionStore } from '@/lib/stores/session.store';
import type { AdminReportDetail, PublicProfile } from '@/lib/types/reports.types';
import { ReportIssueDialog, reportCategoriesFor } from './report-issue-dialog.component';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

const CLAIM_ID = '66666666-6666-4666-8666-666666666666';
const RECIPIENT_ID = '22222222-2222-4222-8222-222222222222';
const DONOR_ID = '11111111-1111-4111-8111-111111111111';
const PHOTO = `${RECIPIENT_ID}/33333333-3333-4333-8333-333333333333.jpg`;

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

function signInAs(id: string, role: 'donor' | 'recipient' | 'admin') {
  useSessionStore.setState({ user: { id, name: 'Test', role, status: 'active', language: 'en' }, isAuthenticated: true });
}

afterEach(() => {
  vi.unstubAllGlobals();
  useSessionStore.setState({ user: null, isAuthenticated: false });
  window.localStorage.clear();
});

describe('Spec 08 Frontend Tests', () => {
  describe('Rating summary (FR-47)', () => {
    it('shows the average, count and handovers, or that the user is new', () => {
      const { rerender } = render(<RatingSummary stats={{ averageRating: 4.8, ratingCount: 24, completedHandovers: 31 }} />);
      expect(screen.getByLabelText('Rated 4.8 out of 5 from 24 ratings')).toBeInTheDocument();
      expect(screen.getByText('31 handovers')).toBeInTheDocument();
      rerender(<RatingSummary stats={{ averageRating: null, ratingCount: 0, completedHandovers: 0 }} />);
      expect(screen.getByText('New on Shareplate')).toBeInTheDocument();
    });
  });

  describe('Report issue dialog (FR-44, FR-45)', () => {
    it('offers food problems only to recipients, and only on listings or claims', () => {
      expect(reportCategoriesFor('claim', 'recipient')).toContain('food_safety_or_quality');
      expect(reportCategoriesFor('claim', 'donor')).not.toContain('food_safety_or_quality');
      expect(reportCategoriesFor('user', 'recipient')).toEqual(['no_show', 'misconduct', 'fake_organization', 'other']);
      expect(reportCategoriesFor('listing', 'donor')).toEqual(['misconduct', 'inappropriate_listing', 'other']);
    });

    it('requires a photo for a food problem, then sends the report with uploaded evidence', async () => {
      signInAs(RECIPIENT_ID, 'recipient');
      const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => {
        if (String(url).endsWith('/reports/evidence')) return jsonResponse({ photos: [{ path: PHOTO, previewUrl: 'https://signed.example/p.jpg' }] }, 201);
        return jsonResponse({ id: 'r-1', status: 'open' }, 201);
      });
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(
        <ReportIssueDialog
          target={{ type: 'claim', id: CLAIM_ID, label: 'Claim on "Biryani"' }}
          open
          onOpenChange={vi.fn()}
          defaultCategory="food_safety_or_quality"
        />,
      );

      expect(screen.getByLabelText('What happened?')).toHaveValue('food_safety_or_quality');
      fireEvent.change(screen.getByLabelText('Describe the problem'), { target: { value: 'The rice smelled spoiled when opened' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));
      expect(await screen.findByText('Add at least one photo of the food problem')).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();

      const file = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'spoiled.png', { type: 'image/png' });
      fireEvent.change(screen.getByLabelText(/Photos \(at least 1 required/), { target: { files: [file] } });
      expect(await screen.findByAltText('Evidence photo 1')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Send Report' }));

      expect(await screen.findByText('Thank you. Your report was sent to the Shareplate team for review.')).toBeInTheDocument();
      const report = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/reports'))!;
      expect(JSON.parse(report[1]!.body as string)).toEqual({
        targetType: 'claim',
        targetId: CLAIM_ID,
        category: 'food_safety_or_quality',
        description: 'The rice smelled spoiled when opened',
        evidencePhotos: [PHOTO],
      });
    });
  });

  describe('Public profile (FR-47)', () => {
    const profile: PublicProfile = {
      id: DONOR_ID,
      name: 'Kacchi Bhai',
      role: 'donor',
      donorType: 'restaurant',
      available: true,
      memberSince: '2026-01-01T00:00:00Z',
      organization: { name: 'Kacchi Bhai Ltd', type: 'restaurant', verified: true },
      stats: { averageRating: 4.5, ratingCount: 2, completedHandovers: 7 },
      recentRatings: [{ score: 5, comment: 'Great food', createdAt: '2026-11-01T00:00:00Z', raterName: 'Asha Shelter' }],
    };

    it('shows the rating, handovers and recent ratings with a Report User action', async () => {
      signInAs(RECIPIENT_ID, 'recipient');
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(profile)));
      renderWithClient(<PublicProfileCard userId={DONOR_ID} />);

      expect(await screen.findByRole('heading', { name: /Kacchi Bhai Ltd/ })).toBeInTheDocument();
      expect(screen.getByText('4.5')).toBeInTheDocument();
      expect(screen.getByText('7')).toBeInTheDocument();
      expect(screen.getByText('“Great food”')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Report User' })).toBeInTheDocument();
    });

    it('does not offer reporting yourself', async () => {
      signInAs(DONOR_ID, 'donor');
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(profile)));
      renderWithClient(<PublicProfileCard userId={DONOR_ID} />);
      await screen.findByRole('heading', { name: /Kacchi Bhai Ltd/ });
      expect(screen.queryByRole('button', { name: 'Report User' })).not.toBeInTheDocument();
    });
  });

  describe('Admin moderation (FR-46, UI-6)', () => {
    const report: AdminReportDetail = {
      id: 'r-1',
      targetType: 'claim',
      targetLabel: 'Claim on "Biryani"',
      category: 'food_safety_or_quality',
      priority: true,
      description: 'The rice smelled spoiled when opened',
      evidenceCount: 1,
      status: 'under_review',
      resolutionAction: null,
      reporter: { id: RECIPIENT_ID, name: 'Asha', email: 'asha@example.com', role: 'recipient' },
      targetUserId: DONOR_ID,
      targetUserName: 'Kacchi Bhai',
      targetUserStatus: 'active',
      listing: { id: 'l-1', title: 'Biryani', status: 'closed' },
      claim: { id: CLAIM_ID, status: 'closed' },
      reviewedBy: null,
      reviewedAt: null,
      createdAt: '2026-11-20T10:00:00Z',
      updatedAt: '2026-11-20T10:00:00Z',
      outcomeNotes: null,
      evidence: [{ path: PHOTO, url: 'https://signed.example/p.jpg' }],
      targetUser: { id: DONOR_ID, name: 'Kacchi Bhai', role: 'donor', status: 'active', email: 'k@example.com', phone: null, priorReports: 1 },
    };

    it('shows evidence, requires notes and confirms before suspending', async () => {
      let current: AdminReportDetail = report;
      const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
        if (init?.method === 'POST') {
          current = { ...report, status: 'resolved', resolutionAction: 'user_suspended', outcomeNotes: 'Confirmed' };
        }
        return jsonResponse(current);
      });
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<ReportReview reportId="r-1" />);

      expect(await screen.findByAltText('Evidence photo 1')).toHaveAttribute('src', 'https://signed.example/p.jpg');
      expect(screen.getAllByText('Priority').length).toBeGreaterThan(0);
      fireEvent.click(screen.getByLabelText(/Suspend user/));
      fireEvent.click(screen.getByRole('button', { name: 'Review Decision' }));
      expect(await screen.findByText('Outcome notes are required (at least 5 characters)')).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/Outcome notes/), { target: { value: 'Confirmed spoiled food with photo' } });
      fireEvent.click(screen.getByRole('button', { name: 'Review Decision' }));
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveTextContent('Kacchi Bhai will be signed out and blocked immediately');
      fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm: Suspend user' }));

      await waitFor(() => {
        const post = fetchMock.mock.calls.find(([, init]) => init?.method === 'POST')!;
        expect(JSON.parse(post[1]!.body as string)).toEqual({
          status: 'resolved',
          resolutionAction: 'user_suspended',
          outcomeNotes: 'Confirmed spoiled food with photo',
        });
      });
      expect(await screen.findByText('Resolved: Suspend user')).toBeInTheDocument();
    });

    it('only offers actions the report supports', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse({ ...report, listing: null, targetUser: null, targetUserId: null })));
      renderWithClient(<ReportReview reportId="r-1" />);
      await screen.findByText('What was reported');
      expect(screen.getByLabelText(/Dismiss/)).toBeInTheDocument();
      expect(screen.queryByLabelText(/Remove listing/)).not.toBeInTheDocument();
      expect(screen.queryByLabelText(/Suspend user/)).not.toBeInTheDocument();
    });
  });

  describe('Restricted accounts (FR-46)', () => {
    it('signs a suspended user out as soon as the API refuses them', async () => {
      window.localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, JSON.stringify('jwt'));
      const assign = vi.fn();
      vi.stubGlobal('location', { ...window.location, pathname: '/listings/new', assign });
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          jsonResponse({ success: false, statusCode: 403, errorCode: 'ACCOUNT_RESTRICTED', message: 'Your account is suspended.', timestamp: '' }, 403),
        ),
      );

      await expect(apiRequest('/listings', { method: 'POST', body: {} })).rejects.toThrow('Your account is suspended.');
      expect(window.localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
      expect(assign).toHaveBeenCalledWith('/login?restricted=1');
    });
  });
});

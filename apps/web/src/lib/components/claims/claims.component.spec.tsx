import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/lib/config/query-client.config';
import type { Claim } from '@/lib/types/claims.types';
import type { ListingDetail } from '@/lib/types/listings.types';
import { toDateTimeLocalValue } from '@/lib/utils/date.utils';
import { ClaimForm, defaultArrival } from './claim-form.component';
import { ListingClaimsPanel } from './listing-claims-panel.component';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const LISTING_ID = '44444444-4444-4444-8444-444444444444';

const listing = {
  id: LISTING_ID,
  title: 'Chicken Biryani',
  remainingQuantity: 20,
  quantity: 20,
  unit: { id: 'unit-1', code: 'portions', nameEn: 'Portions', nameBn: 'প্লেট' },
  pickupWindowStart: inHours(0),
  pickupWindowEnd: inHours(3),
  expiresAt: inHours(4),
  status: 'listed',
} as unknown as ListingDetail;

function claim(overrides: Partial<Claim> = {}): Claim {
  return {
    id: 'claim-1',
    status: 'claimed',
    quantity: 8,
    collectorName: 'Rahim',
    collectorPhone: '+8801711111111',
    estimatedArrivalAt: inHours(1),
    noteToDonor: 'We will bring containers',
    reason: null,
    acceptedAt: null,
    collectedAt: null,
    closedAt: null,
    cancelledAt: null,
    createdAt: inHours(0),
    updatedAt: inHours(0),
    recipientId: 'recipient-1',
    organization: { id: 'org-1', name: 'Asha Shelter', verified: true },
    listing: {
      id: LISTING_ID,
      title: 'Chicken Biryani',
      status: 'listed',
      quantity: 20,
      remainingQuantity: 20,
      photo: null,
      pickupWindowStart: inHours(0),
      pickupWindowEnd: inHours(3),
      expiresAt: inHours(4),
      donorId: 'donor-1',
      donorName: 'Kacchi Bhai',
      unit: { id: 'unit-1', code: 'portions', nameEn: 'Portions', nameBn: 'প্লেট' },
      area: { id: 'area-1', nameEn: 'Dhanmondi', nameBn: 'ধানমন্ডি' },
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

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Spec 05 Frontend Claiming Tests', () => {
  describe('Claim form (FR-24)', () => {
    it('defaults to the full remaining quantity and submits a partial claim', async () => {
      const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(claim(), 201));
      vi.stubGlobal('fetch', fetchMock);
      const onClaimed = vi.fn();
      renderWithClient(
        <ClaimForm listing={listing} defaults={{ collectorName: 'Rahim', collectorPhone: '+8801711111111' }} onClaimed={onClaimed} />,
      );

      const quantity = screen.getByLabelText(/Quantity/);
      expect(quantity).toHaveValue(20);
      fireEvent.change(quantity, { target: { value: '8' } });
      fireEvent.click(screen.getByRole('button', { name: 'Submit claim' }));

      await waitFor(() => expect(onClaimed).toHaveBeenCalled());
      const body = JSON.parse(fetchMock.mock.calls[0]![1]!.body as string);
      expect(body).toMatchObject({ listingId: LISTING_ID, quantity: 8, collectorName: 'Rahim' });
      expect(body.estimatedArrivalAt).toMatch(/Z$/);
    });

    it('blocks claiming more than is left', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<ClaimForm listing={listing} defaults={{ collectorName: 'Rahim', collectorPhone: '+8801711111111' }} />);

      fireEvent.change(screen.getByLabelText(/Quantity/), { target: { value: '25' } });
      fireEvent.click(screen.getByRole('button', { name: 'Submit claim' }));

      expect(await screen.findByText('Only 20 Portions left')).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects a pickup time after the pickup window', async () => {
      vi.stubGlobal('fetch', vi.fn());
      renderWithClient(<ClaimForm listing={listing} defaults={{ collectorName: 'Rahim', collectorPhone: '+8801711111111' }} />);

      fireEvent.change(screen.getByLabelText('Estimated pickup time'), {
        target: { value: toDateTimeLocalValue(inHours(5)) },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Submit claim' }));
      expect(await screen.findByText('Choose a time within the pickup window')).toBeInTheDocument();
    });

    it('shows the server error when the food was claimed meanwhile', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          jsonResponse(
            { success: false, statusCode: 409, errorCode: 'INSUFFICIENT_REMAINING_QUANTITY', message: 'Only 2 portions left on this listing', timestamp: '' },
            409,
          ),
        ),
      );
      renderWithClient(<ClaimForm listing={listing} defaults={{ collectorName: 'Rahim', collectorPhone: '+8801711111111' }} />);
      fireEvent.click(screen.getByRole('button', { name: 'Submit claim' }));
      expect(await screen.findByText('Only 2 portions left on this listing')).toBeInTheDocument();
    });

    it('defaults the pickup time to within the window', () => {
      const lateWindow = { pickupWindowStart: inHours(2), pickupWindowEnd: inHours(3) };
      expect(defaultArrival(lateWindow).toISOString()).toBe(lateWindow.pickupWindowStart);
    });
  });

  describe('Donor claim review (FR-25)', () => {
    it('lists claims with organization details and accepts one', async () => {
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) =>
        init?.method === 'POST' ? jsonResponse(claim({ status: 'accepted' })) : jsonResponse([claim()]),
      );
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<ListingClaimsPanel listingId={LISTING_ID} canRespond />);

      expect(await screen.findByText('Asha Shelter')).toBeInTheDocument();
      expect(screen.getByText('Verified')).toBeInTheDocument();
      expect(screen.getByText('“We will bring containers”')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('button', { name: 'Accept' }));
      await waitFor(() =>
        expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/claims/claim-1/accept') && init?.method === 'POST')).toBe(true),
      );
    });

    it('asks for confirmation before declining, with an optional reason', async () => {
      const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'POST' ? jsonResponse(claim({ status: 'declined' })) : jsonResponse([claim()]),
      );
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<ListingClaimsPanel listingId={LISTING_ID} canRespond />);

      fireEvent.click(await screen.findByRole('button', { name: 'Decline' }));
      const dialog = screen.getByRole('dialog');
      expect(dialog).toHaveTextContent('Decline this claim?');
      fireEvent.change(screen.getByLabelText(/Reason/), { target: { value: 'Reserved for a partner' } });
      fireEvent.click(screen.getByRole('button', { name: 'Decline claim' }));

      await waitFor(() => {
        const call = fetchMock.mock.calls.find(([url]) => String(url).endsWith('/decline'));
        expect(JSON.parse(call![1]!.body as string)).toEqual({ reason: 'Reserved for a partner' });
      });
    });

    it('hides Accept/Decline from admins viewing someone else’s listing', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse([claim()])));
      renderWithClient(<ListingClaimsPanel listingId={LISTING_ID} canRespond={false} />);
      expect(await screen.findByText('Asha Shelter')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Accept' })).not.toBeInTheDocument();
    });
  });
});

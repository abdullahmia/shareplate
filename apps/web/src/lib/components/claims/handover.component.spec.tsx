import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/lib/config/query-client.config';
import { useSessionStore } from '@/lib/stores/session.store';
import type { Claim, HandoverDetails } from '@/lib/types/claims.types';
import { toDateTimeLocalValue } from '@/lib/utils/date.utils';
import { ClaimDetailPage } from './claim-detail-page.component';
import { ClaimStatusStepper } from './claim-status-stepper.component';
import { HandoverCodeCard } from './handover-code-card.component';
import { HandoverConfirmDialog } from './handover-confirm-dialog.component';
import { PickupArrangementForm } from './pickup-arrangement-form.component';
import { RatingPrompt } from './rating-prompt.component';

vi.mock('@/lib/config/supabase.config', () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabaseBrowserClient: { channel: () => channel, removeChannel: async () => undefined } };
});

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();
const CLAIM_ID = '66666666-6666-4666-8666-666666666666';

function claim(overrides: Partial<Claim> = {}): Claim {
  return {
    id: CLAIM_ID,
    status: 'accepted',
    quantity: 8,
    collectorName: 'Rahim',
    collectorPhone: '+8801711111111',
    estimatedArrivalAt: inHours(1),
    noteToDonor: null,
    reason: null,
    acceptedAt: inHours(-0.5),
    collectedAt: null,
    closedAt: null,
    cancelledAt: null,
    createdAt: inHours(-1),
    updatedAt: inHours(-0.5),
    recipientId: 'recipient-1',
    organization: { id: 'org-1', name: 'Asha Shelter', verified: true },
    listing: {
      id: 'listing-1',
      title: 'Chicken Biryani',
      status: 'listed',
      quantity: 20,
      remainingQuantity: 12,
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

function handoverDetails(overrides: Partial<HandoverDetails> = {}): HandoverDetails {
  return {
    claim: claim(),
    viewerRole: 'recipient',
    pickup: {
      exactAddress: 'House 7, Road 9, Dhanmondi',
      lat: 23.7461,
      lng: 90.3742,
      pickupInstructions: 'Ring the bell',
      contactPhone: '+8801811111111',
    },
    handoverCode: '482910',
    handover: { usedAt: null, attemptsRemaining: 5, locked: false },
    rating: { canRate: false, viewerRating: null },
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

function signInAs(id: string, role: 'donor' | 'recipient') {
  useSessionStore.setState({
    user: { id, name: 'Test', role, status: 'active', language: 'en' },
    isAuthenticated: true,
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  useSessionStore.setState({ user: null, isAuthenticated: false });
});

describe('Spec 06 Frontend Handover Tests', () => {
  describe('Claim status stepper (FR-33)', () => {
    it('marks earlier steps done and the current one', () => {
      render(<ClaimStatusStepper status="accepted" />);
      const steps = within(screen.getByRole('list', { name: 'Claim progress' })).getAllByRole('listitem');
      ['Listed', 'Claimed', 'Accepted', 'Collected', 'Closed'].forEach((label, i) =>
        expect(steps[i]).toHaveTextContent(label),
      );
      expect(steps[2]).toHaveAttribute('aria-current', 'step');
      expect(steps[1]).toHaveTextContent('(done)');
    });

    it('stops at the last step reached for a cancelled claim', () => {
      render(<ClaimStatusStepper status="cancelled" wasAccepted />);
      const list = screen.getByRole('list', { name: 'Claim progress' });
      expect(list).toHaveTextContent('Accepted');
      expect(list).not.toHaveTextContent('Collected');
      expect(within(list).getByText('Cancelled')).toBeInTheDocument();
    });
  });

  it('shows the handover code large with instructions (FR-34)', () => {
    render(<HandoverCodeCard code="482910" />);
    expect(screen.getByLabelText('Handover code 4 8 2 9 1 0')).toHaveTextContent('482910');
    expect(screen.getByText('Show this code to the Donor when collecting the food.')).toBeInTheDocument();
  });

  describe('Donor handover confirmation (FR-34)', () => {
    it('fills all boxes from a pasted code and submits it', async () => {
      const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(claim({ status: 'closed' })));
      vi.stubGlobal('fetch', fetchMock);
      const onConfirmed = vi.fn();
      renderWithClient(<HandoverConfirmDialog claim={claim()} open onOpenChange={vi.fn()} onConfirmed={onConfirmed} />);

      const submit = screen.getByRole('button', { name: 'Confirm Handover' });
      expect(submit).toBeDisabled();
      fireEvent.paste(screen.getByLabelText('Digit 1'), { clipboardData: { getData: () => '482910' } });
      expect(screen.getByLabelText('Digit 6')).toHaveValue('0');
      fireEvent.click(submit);

      await waitFor(() => expect(onConfirmed).toHaveBeenCalled());
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toMatch(/\/claims\/.+\/confirm-handover$/);
      expect(JSON.parse(init!.body as string)).toEqual({ handoverCode: '482910' });
    });

    it('moves to the next box while typing and back on Backspace', () => {
      renderWithClient(<HandoverConfirmDialog claim={claim()} open onOpenChange={vi.fn()} />);
      fireEvent.change(screen.getByLabelText('Digit 1'), { target: { value: '4' } });
      expect(screen.getByLabelText('Digit 2')).toHaveFocus();
      fireEvent.change(screen.getByLabelText('Digit 2'), { target: { value: '8' } });
      fireEvent.keyDown(screen.getByLabelText('Digit 3'), { key: 'Backspace' });
      expect(screen.getByLabelText('Digit 2')).toHaveValue('');
      expect(screen.getByLabelText('Digit 1')).toHaveValue('4');
    });

    it('shows how many attempts are left after a wrong code', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          jsonResponse(
            { success: false, statusCode: 400, errorCode: 'INVALID_HANDOVER_CODE', message: 'Incorrect handover code. 4 attempts left.', timestamp: '' },
            400,
          ),
        ),
      );
      renderWithClient(<HandoverConfirmDialog claim={claim()} open onOpenChange={vi.fn()} />);
      fireEvent.paste(screen.getByLabelText('Digit 1'), { clipboardData: { getData: () => '000000' } });
      fireEvent.click(screen.getByRole('button', { name: 'Confirm Handover' }));
      expect(await screen.findByText('Incorrect handover code. 4 attempts left.')).toBeInTheDocument();
      expect(screen.getByLabelText('Digit 1')).toHaveValue('');
    });
  });

  describe('Collection details (FR-29)', () => {
    it('rejects an arrival time outside the pickup window', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<PickupArrangementForm claim={claim()} />);
      fireEvent.change(screen.getByLabelText('Estimated arrival'), { target: { value: toDateTimeLocalValue(inHours(5)) } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Collection Details' }));
      expect(await screen.findByText('Choose a time within the pickup window')).toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('saves a new collector', async () => {
      const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse(claim({ collectorName: 'Karim Mia' })));
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<PickupArrangementForm claim={claim()} />);
      fireEvent.change(screen.getByLabelText('Collector name'), { target: { value: 'Karim Mia' } });
      fireEvent.click(screen.getByRole('button', { name: 'Save Collection Details' }));

      expect(await screen.findByText('Collection details saved. The donor can see them.')).toBeInTheDocument();
      const [url, init] = fetchMock.mock.calls[0]!;
      expect(url).toMatch(/\/pickup-arrangement$/);
      expect(init!.method).toBe('PATCH');
      expect(JSON.parse(init!.body as string)).toMatchObject({ collectorName: 'Karim Mia', collectorPhone: '+8801711111111' });
    });
  });

  describe('Rating prompt (FR-43)', () => {
    it('requires a star rating, then submits it', async () => {
      const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => jsonResponse({ id: 'r1', score: 4 }, 201));
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(
        <RatingPrompt claimId={CLAIM_ID} counterpartyName="Kacchi Bhai" rating={{ canRate: true, viewerRating: null }} />,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Submit Rating' }));
      expect(await screen.findByText('Choose from 1 to 5 stars')).toBeInTheDocument();

      fireEvent.click(screen.getByRole('radio', { name: /4 stars/ }));
      fireEvent.click(screen.getByRole('button', { name: 'Submit Rating' }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(fetchMock.mock.calls[0]![0]).toMatch(/\/claims\/.+\/ratings$/);
      expect(JSON.parse(fetchMock.mock.calls[0]![1]!.body as string)).toEqual({ score: 4 });
    });

    it('shows the rating already given', () => {
      renderWithClient(
        <RatingPrompt
          claimId={CLAIM_ID}
          counterpartyName="Kacchi Bhai"
          rating={{ canRate: false, viewerRating: { score: 5, comment: 'Lovely', createdAt: inHours(0) } }}
        />,
      );
      expect(screen.getByLabelText('5 out of 5 stars')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Submit Rating' })).not.toBeInTheDocument();
    });
  });

  describe('Claim detail page (UC-05)', () => {
    const routeFetch = (detail: Claim, handover: HandoverDetails) =>
      vi.fn(async (url: string) =>
        String(url).endsWith('/handover-details')
          ? jsonResponse(handover)
          : String(url).endsWith('/messages')
            ? jsonResponse({
                items: [],
                chat: { canSend: true, closesAt: null },
                participants: { recipient: { id: 'recipient-1', name: 'Asha Shelter' }, donor: { id: 'donor-1', name: 'Kacchi Bhai' } },
              })
            : jsonResponse(detail),
      );

    it('shows the recipient the code, unlocked address and directions', async () => {
      signInAs('recipient-1', 'recipient');
      vi.stubGlobal('fetch', routeFetch(claim(), handoverDetails()));
      renderWithClient(<ClaimDetailPage claimId={CLAIM_ID} />);

      expect(await screen.findByLabelText('Handover code 4 8 2 9 1 0')).toBeInTheDocument();
      expect(screen.getByText('House 7, Road 9, Dhanmondi')).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Open in Maps' })).toHaveAttribute(
        'href',
        'https://www.google.com/maps/dir/?api=1&destination=23.7461,90.3742',
      );
      expect(screen.getByRole('link', { name: /Call Kacchi Bhai/ })).toHaveAttribute('href', 'tel:+8801811111111');
      expect(screen.getByRole('form', { name: 'Collection details' })).toBeInTheDocument();
    });

    it('shows the donor the expected collector and code entry, never the code', async () => {
      signInAs('donor-1', 'donor');
      vi.stubGlobal('fetch', routeFetch(claim(), handoverDetails({ viewerRole: 'donor', handoverCode: null })));
      renderWithClient(<ClaimDetailPage claimId={CLAIM_ID} />);

      expect(await screen.findByRole('heading', { name: 'Expected collector' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /\+8801711111111/ })).toHaveAttribute('href', 'tel:+8801711111111');
      fireEvent.click(screen.getByRole('button', { name: 'Enter Handover Code' }));
      expect(screen.getByRole('dialog')).toHaveTextContent('Ask Rahim from Asha Shelter');
      expect(screen.queryByLabelText(/Handover code \d/)).not.toBeInTheDocument();
    });

    it('celebrates a closed handover and prompts for a rating', async () => {
      signInAs('donor-1', 'donor');
      const closed = claim({ status: 'closed', collectedAt: inHours(0), closedAt: inHours(0) });
      vi.stubGlobal(
        'fetch',
        routeFetch(closed, handoverDetails({ claim: closed, viewerRole: 'donor', handoverCode: null, rating: { canRate: true, viewerRating: null } })),
      );
      renderWithClient(<ClaimDetailPage claimId={CLAIM_ID} />);

      expect(await screen.findByText('Handover complete')).toBeInTheDocument();
      expect(await screen.findByRole('heading', { name: 'Rate Asha Shelter' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Cancel Claim' })).not.toBeInTheDocument();
    });
  });
});

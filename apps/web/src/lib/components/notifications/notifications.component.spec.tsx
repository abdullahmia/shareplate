import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ClaimChatBox } from '@/lib/components/claims/claim-chat-box.component';
import { NotificationsBell } from '@/lib/components/shell/notifications-bell.component';
import { createQueryClient } from '@/lib/config/query-client.config';
import { useSessionStore } from '@/lib/stores/session.store';
import type { AppNotification, ClaimMessagesResponse, NotificationPreference } from '@/lib/types/notifications.types';
import { notificationHref } from '@/lib/utils/notification-link.utils';
import { NotificationCenter } from './notification-center.component';
import { NotificationPreferencesPage } from './notification-preferences.component';

const push = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  usePathname: () => '/',
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock('@/lib/config/supabase.config', () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return { supabaseBrowserClient: { channel: () => channel, removeChannel: async () => undefined } };
});

const CLAIM_ID = '66666666-6666-4666-8666-666666666666';
const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

function notification(overrides: Partial<AppNotification> = {}): AppNotification {
  return {
    id: 'n-1',
    eventType: 'claim_accepted',
    titleEn: 'Claim accepted',
    titleBn: 'দাবি গৃহীত',
    bodyEn: 'Your claim for 8 portions was accepted.',
    bodyBn: 'আপনার দাবি গৃহীত হয়েছে।',
    referenceType: 'claim',
    referenceId: CLAIM_ID,
    channels: ['in_app', 'email'],
    isRead: false,
    readAt: null,
    sentAt: inHours(-0.1),
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function renderWithClient(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

function signIn() {
  useSessionStore.setState({
    user: { id: 'recipient-1', name: 'Asha', role: 'recipient', status: 'active', language: 'en' },
    isAuthenticated: true,
  });
}

const listResponse = (items: AppNotification[], unreadCount: number) => ({
  items,
  unreadCount,
  meta: { page: 1, limit: 20, totalItems: items.length, totalPages: 1 },
});

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
  useSessionStore.setState({ user: null, isAuthenticated: false });
});

describe('Spec 07 Frontend Notification Tests', () => {
  it('links notifications to their claim, listing or verification page', () => {
    expect(notificationHref({ referenceType: 'claim', referenceId: CLAIM_ID })).toBe(`/claims/${CLAIM_ID}`);
    expect(notificationHref({ referenceType: 'listing', referenceId: 'l-1' })).toBe('/listings/l-1');
    expect(notificationHref({ referenceType: 'organization', referenceId: 'o-1' }, 'recipient')).toBe('/verification');
    expect(notificationHref({ referenceType: 'organization', referenceId: 'o-1' }, 'admin')).toBe('/admin/verifications/o-1');
    expect(notificationHref({ referenceType: null, referenceId: null })).toBe('/notifications');
  });

  describe('Notification bell (FR-37, NFR-03)', () => {
    it('shows the unread count and opens a notification, marking it read', async () => {
      signIn();
      const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
        String(url).includes('/read') ? jsonResponse({ read: true }) : jsonResponse(listResponse([notification()], 3)),
      );
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<NotificationsBell />);

      const bell = await screen.findByRole('button', { name: 'Notifications (3 unread)' });
      expect(screen.getByTestId('notification-badge')).toHaveTextContent('3');
      fireEvent.click(bell);
      const dropdown = screen.getByRole('region', { name: 'Recent notifications' });
      fireEvent.click(within(dropdown).getByText('Claim accepted'));

      expect(push).toHaveBeenCalledWith(`/claims/${CLAIM_ID}`);
      await waitFor(() =>
        expect(fetchMock.mock.calls.some(([url, init]) => String(url).endsWith('/notifications/n-1/read') && init?.method === 'POST')).toBe(true),
      );
    });

    it('marks everything read from the dropdown', async () => {
      signIn();
      const fetchMock = vi.fn(async (url: string, _init?: RequestInit) =>
        String(url).endsWith('/read-all') ? jsonResponse({ updated: 1 }) : jsonResponse(listResponse([notification()], 1)),
      );
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<NotificationsBell />);
      fireEvent.click(await screen.findByRole('button', { name: 'Notifications (1 unread)' }));
      fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }));
      await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/notifications/read-all'))).toBe(true));
    });
  });

  describe('Notification center (FR-37)', () => {
    it('filters to unread notifications', async () => {
      signIn();
      const fetchMock = vi.fn(async (_url: string) => jsonResponse(listResponse([notification()], 1)));
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<NotificationCenter />);

      expect(await screen.findByText('Your claim for 8 portions was accepted.')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('tab', { name: /Unread/ }));
      await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).includes('unreadOnly=true'))).toBe(true));
    });
  });

  describe('Notification settings (FR-42)', () => {
    const prefs: NotificationPreference[] = [
      { eventType: 'claim_received', inApp: true, email: true, sms: false, webPush: false, smsAvailable: false },
      { eventType: 'claim_accepted', inApp: true, email: true, sms: true, webPush: false, smsAvailable: true },
    ];

    it('locks in-app on, offers SMS only where available, and saves changes', async () => {
      const fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
        init?.method === 'PUT' ? jsonResponse(JSON.parse(init.body as string).preferences.map((p: object, i: number) => ({ ...prefs[i], ...p }))) : jsonResponse(prefs),
      );
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<NotificationPreferencesPage />);

      expect(await screen.findByLabelText('Claim accepted: in-app (always on)')).toBeDisabled();
      expect(screen.queryByLabelText('New claim on my listing: SMS')).not.toBeInTheDocument();
      expect(screen.getByText('New claim on my listing: SMS not available')).toBeInTheDocument();

      const save = screen.getByRole('button', { name: 'Save Settings' });
      expect(save).toBeDisabled();
      fireEvent.click(screen.getByLabelText('Claim accepted: SMS'));
      fireEvent.click(save);

      expect(await screen.findByText('Notification settings saved.')).toBeInTheDocument();
      const put = fetchMock.mock.calls.find(([, init]) => init?.method === 'PUT')!;
      expect(JSON.parse(put[1]!.body as string).preferences).toEqual([
        { eventType: 'claim_received', inApp: true, email: true, sms: false, webPush: false },
        { eventType: 'claim_accepted', inApp: true, email: true, sms: false, webPush: false },
      ]);
    });
  });

  describe('Claim chat (FR-41)', () => {
    const conversation = (overrides: Partial<ClaimMessagesResponse> = {}): ClaimMessagesResponse => ({
      items: [
        { id: 'm-1', senderId: 'donor-1', text: 'Food is packed and ready', isRead: false, sentAt: inHours(-0.2), mine: false },
      ],
      chat: { canSend: true, closesAt: null },
      participants: { recipient: { id: 'recipient-1', name: 'Asha Shelter' }, donor: { id: 'donor-1', name: 'Kacchi Bhai' } },
      ...overrides,
    });

    it('shows the conversation, marks it read and sends a message', async () => {
      const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
        if (String(url).endsWith('/messages/read')) return jsonResponse({ updated: 1 });
        if (init?.method === 'POST') {
          return jsonResponse({ id: 'm-2', senderId: 'recipient-1', text: 'Our driver Rahim is on the way', isRead: false, sentAt: inHours(0), mine: true }, 201);
        }
        return jsonResponse(conversation());
      });
      vi.stubGlobal('fetch', fetchMock);
      renderWithClient(<ClaimChatBox claimId={CLAIM_ID} />);

      expect(await screen.findByText('Food is packed and ready')).toBeInTheDocument();
      expect(screen.getByText('Kacchi Bhai')).toBeInTheDocument();
      await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith('/messages/read'))).toBe(true));

      fireEvent.change(screen.getByLabelText('Message'), { target: { value: 'Our driver Rahim is on the way' } });
      fireEvent.click(screen.getByRole('button', { name: 'Send message' }));
      expect(await screen.findByText('Our driver Rahim is on the way')).toBeInTheDocument();
      const post = fetchMock.mock.calls.find(([url, init]) => String(url).endsWith('/messages') && init?.method === 'POST')!;
      expect(JSON.parse(post[1]!.body as string)).toEqual({ text: 'Our driver Rahim is on the way' });
      expect(screen.getByLabelText('Message')).toHaveValue('');
    });

    it('counts down after the handover closes', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => jsonResponse(conversation({ chat: { canSend: true, closesAt: inHours(5.5) } }))));
      renderWithClient(<ClaimChatBox claimId={CLAIM_ID} />);
      expect(await screen.findByText(/Chat closes in 5h (29|30)m\./)).toBeInTheDocument();
    });

    it('becomes read-only once the window has passed', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () =>
          jsonResponse(conversation({ chat: { canSend: false, closesAt: inHours(-1), reason: 'window_expired' } })),
        ),
      );
      renderWithClient(<ClaimChatBox claimId={CLAIM_ID} />);
      expect(await screen.findByText('This chat is closed. Messages are kept for 90 days.')).toBeInTheDocument();
      expect(screen.queryByLabelText('Message')).not.toBeInTheDocument();
    });
  });
});

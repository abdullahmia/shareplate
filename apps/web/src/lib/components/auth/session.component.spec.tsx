import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/lib/config/query-client.config';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { localStorageService } from '@/lib/storages/local.storage';
import { ROLE_COOKIE, useSessionStore } from '@/lib/stores/session.store';
import { getLoginRoute, getPostLoginRoute } from '@/lib/utils/redirect.utils';
import { LoginForm } from './login-form.component';
import { SessionGate } from './session-gate.component';

const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
const pathname = vi.hoisted(() => ({ current: '/verification' }));

vi.mock('next/navigation', () => ({
  useRouter: () => router,
  usePathname: () => pathname.current,
}));

vi.mock('@/lib/config/supabase.config', () => ({
  supabaseBrowserClient: { auth: { signInWithOAuth: vi.fn() } },
}));

const recipient = {
  id: 'u-1',
  name: 'Asha Shelter',
  email: 'asha@shareplate.org',
  role: 'recipient' as const,
  status: 'active' as const,
  language: 'en' as const,
};

function jsonResponse(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
}

function renderWithProviders(ui: React.ReactElement) {
  return render(<QueryClientProvider client={createQueryClient()}>{ui}</QueryClientProvider>);
}

function roleCookie() {
  return document.cookie
    .split('; ')
    .find((c) => c.startsWith(`${ROLE_COOKIE}=`))
    ?.split('=')[1];
}

beforeEach(() => {
  useSessionStore.getState().clearSession();
  router.push.mockReset();
  router.replace.mockReset();
  pathname.current = '/verification';
  window.history.replaceState({}, '', '/login');
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Session wiring (FR-03, FR-04)', () => {
  describe('getPostLoginRoute', () => {
    it('returns to the requested page on this site', () => {
      expect(getPostLoginRoute('recipient', '/verification')).toBe('/verification');
      expect(getPostLoginRoute('admin', '/admin/verifications?status=pending')).toBe(
        '/admin/verifications?status=pending',
      );
    });

    it('ignores external and protocol-relative targets (no open redirect)', () => {
      for (const next of ['https://evil.example', '//evil.example', '/\\evil.example', null]) {
        expect(getPostLoginRoute('recipient', next)).toBe('/dashboard');
      }
    });

    it('builds a login URL that returns to the current page', () => {
      expect(getLoginRoute('/admin/verifications')).toBe('/login?next=%2Fadmin%2Fverifications');
      expect(getLoginRoute('/login')).toBe('/login');
    });
  });

  describe('LoginForm', () => {
    function signIn() {
      fireEvent.change(screen.getByLabelText('Email or phone number'), {
        target: { value: recipient.email },
      });
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'CorrectPassword1' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));
    }

    it('stores the session and role cookie, then opens the dashboard', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() =>
          jsonResponse(200, {
            accessToken: 'access-jwt',
            refreshToken: 'refresh-token',
            expiresIn: 3600,
            user: recipient,
          }),
        ),
      );
      renderWithProviders(<LoginForm />);
      signIn();

      await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/dashboard'));
      expect(localStorageService.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('access-jwt');
      expect(localStorageService.getItem(STORAGE_KEYS.REFRESH_TOKEN)).toBe('refresh-token');
      expect(useSessionStore.getState().user).toMatchObject({ id: 'u-1', role: 'recipient' });
      expect(roleCookie()).toBe('recipient');
    });

    it('returns to the page in ?next= after signing in', async () => {
      window.history.replaceState({}, '', '/login?next=%2Fverification');
      vi.stubGlobal(
        'fetch',
        vi.fn(() =>
          jsonResponse(200, { accessToken: 'a', refreshToken: 'r', expiresIn: 3600, user: recipient }),
        ),
      );
      renderWithProviders(<LoginForm />);
      signIn();

      await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/verification'));
    });

    it('confirms the account was verified when arriving from the OTP form', async () => {
      window.history.replaceState({}, '', '/login?verified=1');
      renderWithProviders(<LoginForm />);

      expect(await screen.findByText('Account verified. Sign in to continue.')).toBeInTheDocument();
    });

    it('stays on the form and stores nothing when sign-in fails', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn(() =>
          jsonResponse(401, {
            success: false,
            statusCode: 401,
            errorCode: 'UNAUTHORIZED',
            message: 'Invalid credentials',
            timestamp: new Date().toISOString(),
          }),
        ),
      );
      renderWithProviders(<LoginForm />);
      signIn();

      expect(await screen.findByText('Invalid credentials')).toBeInTheDocument();
      expect(router.replace).not.toHaveBeenCalled();
      expect(localStorageService.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
    });
  });

  describe('SessionGate', () => {
    it('sends visitors without a token to login, returning them here afterwards', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      render(<SessionGate>protected content</SessionGate>);

      await waitFor(() =>
        expect(router.replace).toHaveBeenCalledWith('/login?next=%2Fverification'),
      );
      expect(screen.queryByText('protected content')).not.toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('restores the session from a stored token after a page load', async () => {
      localStorageService.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'access-jwt');
      const fetchMock = vi.fn((_url: string, init?: RequestInit) => {
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer access-jwt');
        return jsonResponse(200, recipient);
      });
      vi.stubGlobal('fetch', fetchMock);
      render(<SessionGate>protected content</SessionGate>);

      expect(await screen.findByText('protected content')).toBeInTheDocument();
      expect(String(fetchMock.mock.calls[0]?.[0])).toMatch(/\/users\/me$/);
      expect(useSessionStore.getState().user?.role).toBe('recipient');
      expect(roleCookie()).toBe('recipient');
    });

    it('clears an expired token and sends the user to login', async () => {
      localStorageService.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'expired-jwt');
      vi.stubGlobal(
        'fetch',
        vi.fn(() =>
          jsonResponse(401, {
            success: false,
            statusCode: 401,
            errorCode: 'UNAUTHORIZED',
            message: 'Invalid or expired token',
            timestamp: new Date().toISOString(),
          }),
        ),
      );
      render(<SessionGate>protected content</SessionGate>);

      await waitFor(() =>
        expect(router.replace).toHaveBeenCalledWith('/login?next=%2Fverification'),
      );
      expect(localStorageService.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBeNull();
      expect(screen.queryByText('protected content')).not.toBeInTheDocument();
    });

    it('offers a retry instead of signing out when the API is unreachable', async () => {
      localStorageService.setItem(STORAGE_KEYS.ACCESS_TOKEN, 'access-jwt');
      vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))));
      render(<SessionGate>protected content</SessionGate>);

      expect(await screen.findByText('Could not load your session')).toBeInTheDocument();
      expect(router.replace).not.toHaveBeenCalled();
      expect(localStorageService.getItem(STORAGE_KEYS.ACCESS_TOKEN)).toBe('access-jwt');
    });
  });
});

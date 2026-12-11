import { QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createQueryClient } from '@/lib/config/query-client.config';
import { DeactivateAccountDialog } from '@/lib/components/profile/deactivate-account-dialog.component';
import { resolveRouteAccess } from '@/proxy';
import { OtpVerifyForm } from './otp-verify-form.component';
import { RegisterForm } from './register-form.component';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/',
}));

function renderWithProviders(ui: React.ReactElement) {
  const client = createQueryClient();
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe('Spec 02 Frontend Auth & RBAC Tests', () => {
  it('renders RegisterForm with Donor/Recipient role switch and validates Terms consent (FR-01, NFR-13)', async () => {
    renderWithProviders(<RegisterForm />);

    expect(screen.getByText('Food Donor')).toBeInTheDocument();
    expect(screen.getByText('Recipient organization')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /create account & send otp/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/you must accept the terms of use and privacy policy/i),
      ).toBeInTheDocument();
    });
  });

  it('registers with an email only, leaving the optional phone field blank (FR-01)', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(
        new Response(JSON.stringify({ id: 'u-1', otpSent: true }), {
          status: 201,
          headers: { 'Content-Type': 'application/json' },
        }),
      ),
    );
    vi.stubGlobal('fetch', fetchMock);
    renderWithProviders(<RegisterForm />);

    fireEvent.click(screen.getByRole('tab', { name: 'Recipient organization' }));
    fireEvent.change(screen.getByLabelText('Organization / contact name'), {
      target: { value: 'Asha Shelter' },
    });
    fireEvent.change(screen.getByLabelText('Email address'), {
      target: { value: 'asha@shareplate.org' },
    });
    // Typed and cleared, as a user would
    fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '+880' } });
    fireEvent.change(screen.getByLabelText(/phone number/i), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText(/password/i), { target: { value: 'Password123' } });
    fireEvent.click(screen.getByLabelText(/i agree to the/i));
    fireEvent.click(screen.getByRole('button', { name: /create account & send otp/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Invalid phone number')).not.toBeInTheDocument();
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body).toMatchObject({ email: 'asha@shareplate.org', role: 'recipient' });
    expect(body.phone).toBeUndefined();
    vi.unstubAllGlobals();
  });

  it('validates 6-digit OTP format in OtpVerifyForm (FR-02)', async () => {
    renderWithProviders(<OtpVerifyForm defaultIdentifier="donor@shareplate.org" />);

    const otpInput = screen.getByLabelText(/6-digit verification code/i);
    fireEvent.change(otpInput, { target: { value: '12' } });
    fireEvent.click(screen.getByRole('button', { name: /verify & activate account/i }));

    await waitFor(() => {
      expect(screen.getByText(/otp must be a 6-digit code/i)).toBeInTheDocument();
    });
  });

  it('renders destructive DeactivateAccountDialog confirmation modal (FR-07, UI-6)', () => {
    renderWithProviders(<DeactivateAccountDialog open={true} onOpenChange={() => {}} />);

    expect(screen.getByText('Deactivate your account?')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /confirm deactivation/i })).toBeInTheDocument();
  });

  it('enforces RBAC route access rules in resolveRouteAccess (FR-04)', () => {
    // Unauthenticated user visiting /admin/users -> redirected to /login
    expect(resolveRouteAccess('/admin/users', null)).toEqual({
      allowed: false,
      redirectTo: '/login',
    });

    // Donor visiting /admin/users -> redirected to /dashboard
    expect(resolveRouteAccess('/admin/users', 'donor')).toEqual({
      allowed: false,
      redirectTo: '/dashboard',
    });

    // Recipient visiting /listings/new -> redirected to /dashboard
    expect(resolveRouteAccess('/listings/new', 'recipient')).toEqual({
      allowed: false,
      redirectTo: '/dashboard',
    });

    // Recipients may open a listing to claim it, but not My Listings or the editor (Spec 05)
    const listingId = '44444444-4444-4444-8444-444444444444';
    expect(resolveRouteAccess(`/listings/${listingId}`, 'recipient')).toEqual({ allowed: true });
    expect(resolveRouteAccess('/listings', 'recipient').allowed).toBe(false);
    expect(resolveRouteAccess(`/listings/${listingId}/edit`, 'recipient').allowed).toBe(false);
    expect(resolveRouteAccess(`/listings/${listingId}/edit`, 'donor')).toEqual({ allowed: true });

    // Donor visiting /discover -> redirected to /dashboard
    expect(resolveRouteAccess('/discover', 'donor')).toEqual({
      allowed: false,
      redirectTo: '/dashboard',
    });

    // Admin visiting /admin/users -> allowed
    expect(resolveRouteAccess('/admin/users', 'admin')).toEqual({ allowed: true });
    // Admin is blocked from donor/recipient-only routes, but can still inspect claim details and edit listings
    expect(resolveRouteAccess('/listings/new', 'admin').allowed).toBe(false);
    expect(resolveRouteAccess('/listings', 'admin').allowed).toBe(false);
    expect(resolveRouteAccess(`/listings/${listingId}/edit`, 'admin')).toEqual({ allowed: true });
    expect(resolveRouteAccess('/discover', 'admin').allowed).toBe(false);
    expect(resolveRouteAccess('/claims', 'admin').allowed).toBe(false);
    expect(resolveRouteAccess(`/claims/${listingId}`, 'admin')).toEqual({ allowed: true });
    expect(resolveRouteAccess('/impact', 'admin').allowed).toBe(false);
    expect(resolveRouteAccess('/reports', 'admin').allowed).toBe(false);
  });
});

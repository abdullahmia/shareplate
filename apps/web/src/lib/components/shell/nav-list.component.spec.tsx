import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DonorDashboard } from '@/lib/components/dashboard/donor-dashboard.component';
import { NewListingPage } from '@/lib/components/listings/new-listing-page.component';
import { createQueryClient } from '@/lib/config/query-client.config';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import { useSessionStore } from '@/lib/stores/session.store';
import type { MyOrganization } from '@/lib/types/organizations.types';
import { NavList } from './nav-list.component';

vi.mock('next/navigation', () => ({
  usePathname: () => '/dashboard',
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

const donorOrg = (verificationStatus: MyOrganization['verificationStatus']): MyOrganization => ({
  id: '22222222-2222-4222-8222-222222222222',
  ownerUserId: 'donor-1',
  orgRole: 'donor',
  name: 'Kacchi Bhai Dhanmondi',
  orgType: 'restaurant',
  registrationNumber: 'TL-DHK-2026-0142',
  contactPersonName: 'Mahbub Rahman',
  contactPhone: '+8801711000101',
  addressLine: 'House 21, Road 27, Dhanmondi, Dhaka',
  areaId: null,
  lat: null,
  lng: null,
  estimatedBeneficiaries: null,
  verificationStatus,
  verifiedBadge: verificationStatus === 'approved',
  adminReviewReason: null,
  reviewedAt: null,
  createdAt: '2026-11-18T08:00:00.000Z',
  updatedAt: '2026-11-18T08:00:00.000Z',
  memberRole: 'owner',
  documents: [],
});

function renderWithClient(ui: React.ReactElement, client: QueryClient = createQueryClient()) {
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

afterEach(() => {
  useSessionStore.setState({ user: null, isAuthenticated: false });
  vi.unstubAllGlobals();
});

describe('Sidebar RBAC (NavList) & Donor Verification Gating', () => {
  it('renders a loading skeleton and no role links when session user is not loaded yet', () => {
    useSessionStore.setState({ user: null, isAuthenticated: false });
    renderWithClient(<NavList />);

    expect(screen.getByRole('navigation')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('hides Post surplus food in the sidebar for an unverified donor', () => {
    useSessionStore.setState({
      user: { id: 'donor-1', name: 'New Donor', role: 'donor', status: 'active', language: 'en' },
      isAuthenticated: true,
    });
    const client = createQueryClient();
    client.setQueryData(QUERY_KEYS.MY_ORGANIZATION, null);

    renderWithClient(<NavList />, client);

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My listings' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Verification' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Post surplus food' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Discover food' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Org verifications' })).not.toBeInTheDocument();
  });

  it('shows Post surplus food in the sidebar once the donor is approved by an admin', () => {
    useSessionStore.setState({
      user: { id: 'donor-1', name: 'Verified Donor', role: 'donor', status: 'active', language: 'en' },
      isAuthenticated: true,
    });
    const client = createQueryClient();
    client.setQueryData(QUERY_KEYS.MY_ORGANIZATION, donorOrg('approved'));

    renderWithClient(<NavList />, client);

    expect(screen.getByRole('link', { name: 'Post surplus food' })).toHaveAttribute('href', '/listings/new');
    expect(screen.queryByRole('link', { name: 'Discover food' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('shows only recipient links for a recipient user', () => {
    useSessionStore.setState({
      user: { id: 'recipient-1', name: 'Asha Shelter', role: 'recipient', status: 'active', language: 'en' },
      isAuthenticated: true,
    });

    renderWithClient(<NavList />);

    expect(screen.getByRole('link', { name: 'Discover food' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'My claims' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Post surplus food' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My listings' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Users' })).not.toBeInTheDocument();
  });

  it('shows only admin links for an admin user', () => {
    useSessionStore.setState({
      user: { id: 'admin-1', name: 'Admin', role: 'admin', status: 'active', language: 'en' },
      isAuthenticated: true,
    });

    renderWithClient(<NavList />);

    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Org verifications' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Users' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Audit logs' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Post surplus food' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Discover food' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'My claims' })).not.toBeInTheDocument();
  });

  it('disables Post surplus food on DonorDashboard with an explanation while unverified', () => {
    const client = createQueryClient();
    client.setQueryData(QUERY_KEYS.MY_ORGANIZATION, donorOrg('pending'));

    renderWithClient(<DonorDashboard />, client);

    const postButton = screen.getByRole('button', { name: /post surplus food/i });
    expect(postButton).toBeDisabled();
    expect(postButton).toHaveAccessibleDescription(/posting surplus food stays disabled/i);
  });

  it('blocks the NewListingPage wizard for an unverified donor and links to verification', () => {
    const client = createQueryClient();
    client.setQueryData(QUERY_KEYS.MY_ORGANIZATION, null);

    renderWithClient(<NewListingPage />, client);

    expect(screen.getByText('Verification required')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start verification' })).toHaveAttribute('href', '/verification');
    expect(screen.queryByText(/continue to safety/i)).not.toBeInTheDocument();
  });
});

import { QueryClientProvider, type QueryClient } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VerificationDecisionDialog } from '@/lib/components/admin/verification-decision-dialog.component';
import { RecipientDashboard } from '@/lib/components/dashboard/recipient-dashboard.component';
import { createQueryClient } from '@/lib/config/query-client.config';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { MyOrganization } from '@/lib/types/organizations.types';
import { DocumentDropzone } from './document-dropzone.component';
import { OrganizationOnboardingWizard } from './organization-onboarding-wizard.component';
import { VerificationStatusBanner } from './verification-status-banner.component';
import { VerifiedBadge } from './verified-badge.component';

function renderWithProviders(ui: React.ReactElement, client: QueryClient = createQueryClient()) {
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const pendingOrganization: MyOrganization = {
  id: '11111111-1111-4111-8111-111111111111',
  ownerUserId: 'recipient-1',
  orgRole: 'recipient',
  name: 'Asha Shelter',
  orgType: 'shelter',
  registrationNumber: 'NGO-2024-001',
  contactPersonName: 'Rahima Begum',
  contactPhone: '+8801711000000',
  addressLine: 'House 12, Road 5, Dhanmondi, Dhaka',
  areaId: null,
  lat: null,
  lng: null,
  estimatedBeneficiaries: 120,
  verificationStatus: 'pending',
  verifiedBadge: false,
  adminReviewReason: null,
  reviewedAt: null,
  createdAt: '2026-11-18T08:00:00.000Z',
  updatedAt: '2026-11-18T08:00:00.000Z',
  memberRole: 'owner',
  documents: [],
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Spec 03 Frontend Organization Verification Tests', () => {
  it('renders an accessible VerifiedBadge whose tooltip is linked via aria-describedby (FR-12)', () => {
    render(<VerifiedBadge orgRole="recipient" />);

    const badge = screen.getByText('Verified');
    const tooltipId = badge.getAttribute('aria-describedby');
    expect(badge).toHaveAttribute('tabindex', '0');
    expect(tooltipId).toBeTruthy();
    expect(document.getElementById(tooltipId!)).toHaveTextContent(
      /reviewed by shareplat administrators/i,
    );
  });

  it("shows the admin's exact note and an Update & Resubmit action when info is requested", () => {
    render(
      <VerificationStatusBanner
        organization={{
          name: 'Asha Shelter',
          orgRole: 'recipient',
          verificationStatus: 'info_requested',
          adminReviewReason: 'Please upload a clearer registration certificate.',
        }}
      />,
    );

    expect(screen.getByText('More information requested')).toBeInTheDocument();
    expect(
      screen.getByText('Please upload a clearer registration certificate.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Update & Resubmit' })).toHaveAttribute(
      'href',
      '/verification',
    );
  });

  it('disables Claim Food on the Recipient dashboard with an explanation while unverified (FR-11)', () => {
    const client = createQueryClient();
    client.setQueryData(QUERY_KEYS.MY_ORGANIZATION, pendingOrganization);

    renderWithProviders(<RecipientDashboard />, client);

    const claimButton = screen.getByRole('button', { name: 'Claim Food' });
    expect(claimButton).toBeDisabled();
    expect(claimButton).toHaveAccessibleDescription(/claiming food stays disabled/i);
  });

  it('enables discovery and shows the Verified badge once approved (FR-11, FR-12)', () => {
    const client = createQueryClient();
    client.setQueryData(QUERY_KEYS.MY_ORGANIZATION, {
      ...pendingOrganization,
      verificationStatus: 'approved',
      verifiedBadge: true,
    });

    renderWithProviders(<RecipientDashboard />, client);

    expect(screen.queryByRole('button', { name: 'Claim Food' })).not.toBeInTheDocument();
    expect(screen.getByText('Verified')).toBeInTheDocument();
    expect(screen.getByText(/you can now claim food/i)).toBeInTheDocument();
  });

  it('rejects unsupported and oversized files in the document dropzone (NFR-10)', () => {
    const onFileSelected = vi.fn();
    render(<DocumentDropzone id="test-doc" onFileSelected={onFileSelected} />);
    const input = screen.getByLabelText(/drag & drop a file here/i);

    fireEvent.change(input, {
      target: { files: [new File(['MZ'], 'setup.exe', { type: 'application/x-msdownload' })] },
    });
    expect(screen.getByRole('alert')).toHaveTextContent(/unsupported file type/i);

    const bigPdf = new File(['%PDF-'], 'big.pdf', { type: 'application/pdf' });
    Object.defineProperty(bigPdf, 'size', { value: 12 * 1024 * 1024 });
    fireEvent.change(input, { target: { files: [bigPdf] } });
    expect(screen.getByRole('alert')).toHaveTextContent(/exceeds maximum limit of 10 mb/i);
    expect(onFileSelected).not.toHaveBeenCalled();

    const pdf = new File(['%PDF-1.7'], 'certificate.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [pdf] } });
    expect(onFileSelected).toHaveBeenCalledWith(pdf, 'registration_certificate');
  });

  it('validates onboarding details before moving to the documents step (FR-09)', async () => {
    renderWithProviders(<OrganizationOnboardingWizard orgRole="recipient" onSubmitted={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /continue to documents/i }));

    await waitFor(() => {
      expect(screen.getByText('Organization name is required')).toBeInTheDocument();
    });
    expect(screen.queryByText('Supporting Documents')).not.toBeInTheDocument();
  });

  it('requires a reason before rejecting and does not call the API without one (FR-10)', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    renderWithProviders(
      <VerificationDecisionDialog
        organizationId={pendingOrganization.id}
        organizationName="Asha Shelter"
        decision="rejected"
        onOpenChange={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));

    await waitFor(() => {
      expect(
        screen.getByText(/a reason of at least 5 characters is required/i),
      ).toBeInTheDocument();
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

'use client';

import Link from 'next/link';
import * as React from 'react';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import type { SubmitOrganizationResult } from '@/lib/services/organizations/use-submit-organization.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { OrganizationOnboardingWizard } from './organization-onboarding-wizard.component';
import { OrganizationStatusView } from './organization-status-view.component';
import { VerificationStatusBanner } from './verification-status-banner.component';

/**
 * `/verification`: mandatory organization verification for Recipients (FR-09, FR-11) and
 * optional business verification for Donors (FR-13). Shows the onboarding wizard until an
 * organization exists, then its status.
 */
export function OrganizationVerificationPage() {
  const user = useSessionStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const orgRole = user?.role === 'donor' ? 'donor' : 'recipient';
  const {
    data: organization,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetMyOrganization({
    enabled: !isAdmin,
  });
  const [submitWarning, setSubmitWarning] = React.useState<string | null>(null);

  const handleSubmitted = ({ failedUploads }: SubmitOrganizationResult) => {
    setSubmitWarning(
      failedUploads.length > 0
        ? `Your organization was submitted, but these documents failed to upload: ${failedUploads
            .map((f) => `${f.fileName} (${f.message})`)
            .join('; ')}. Please upload them again below.`
        : null,
    );
  };

  const header =
    orgRole === 'recipient' ? (
      <PageHeader
        title="Organization verification"
        subtitle="Verified organizations can claim surplus food. Submit your registration details and documents for review."
      />
    ) : (
      <PageHeader
        title="Business verification (optional)"
        subtitle="Restaurants, hotels, caterers, groceries and companies can verify their business to earn a Verified badge."
      />
    );

  if (isAdmin) {
    return (
      <div className="space-y-6">
        <PageHeader title="Organization verification" />
        <p className="text-sm text-stone-600">
          Administrators review submissions in the{' '}
          <Link
            href={ROUTES.ADMIN.VERIFICATIONS}
            className="font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900"
          >
            verification queue
          </Link>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {header}
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState
          message={extractFormErrorMessage(error, 'Could not load your organization')}
          onRetry={() => void refetch()}
        />
      ) : organization ? (
        <>
          <FormAlert variant="error" message={submitWarning} />
          <OrganizationStatusView organization={organization} />
        </>
      ) : (
        <>
          {orgRole === 'recipient' && (
            <VerificationStatusBanner organization={null} showAction={false} />
          )}
          <OrganizationOnboardingWizard orgRole={orgRole} onSubmitted={handleSubmitted} />
        </>
      )}
    </div>
  );
}

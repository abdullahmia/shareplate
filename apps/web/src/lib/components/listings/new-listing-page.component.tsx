'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { VerificationStatusBanner } from '@/lib/components/organizations/verification-status-banner.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { ListingWizard } from './listing-wizard.component';

/** `/listings/new` (optionally `?template=<id>` to repeat a past listing, FR-20). */
export function NewListingPage() {
  const router = useRouter();
  const templateId = useSearchParams().get('template');
  const {
    data: organization,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetMyOrganization();
  const isVerifiedDonor = organization?.verificationStatus === 'approved';

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={templateId ? 'Repeat a listing' : 'Post surplus food'}
        subtitle="Three quick steps: food details, safety & timing, pickup."
      />
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError ? (
        <ErrorState
          message={extractFormErrorMessage(error, 'Could not verify your donor status')}
          onRetry={() => void refetch()}
        />
      ) : !isVerifiedDonor ? (
        <VerificationStatusBanner organization={organization ?? null} orgRole="donor" />
      ) : (
        <ListingWizard
          key={templateId ?? 'new'}
          mode="create"
          initialTemplateId={templateId}
          onCompleted={(listing) => router.push(`${ROUTES.LISTING_DETAIL(listing.id)}?published=1`)}
        />
      )}
    </div>
  );
}

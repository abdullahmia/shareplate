'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import * as React from 'react';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { ListingWizard } from './listing-wizard.component';

/** `/listings/new` (optionally `?template=<id>` to repeat a past listing, FR-20). */
export function NewListingPage() {
  const router = useRouter();
  const templateId = useSearchParams().get('template');

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title={templateId ? 'Repeat a Listing' : 'Post Surplus Food'}
        subtitle="Three quick steps: food details, safety & timing, pickup."
      />
      <ListingWizard
        key={templateId ?? 'new'}
        mode="create"
        initialTemplateId={templateId}
        onCompleted={(listing) => router.push(`${ROUTES.LISTING_DETAIL(listing.id)}?published=1`)}
      />
    </div>
  );
}

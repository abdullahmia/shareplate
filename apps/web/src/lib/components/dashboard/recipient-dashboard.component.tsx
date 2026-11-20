'use client';

import Link from 'next/link';
import * as React from 'react';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { VerificationStatusBanner } from '@/lib/components/organizations/verification-status-banner.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyClaims } from '@/lib/services/claims/use-get-claims.service';
import { useGetMyImpact } from '@/lib/services/impact/use-impact.service';
import { useDiscoverListings } from '@/lib/services/listings/use-discover-listings.service';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button } from '@/lib/ui/button.ui';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';
import { formatNumber } from '@/lib/utils/number.utils';

const CLAIM_BLOCKED_REASON_ID = 'claim-blocked-reason';

export function RecipientDashboard() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const impact = useGetMyImpact({ page: 1, limit: 1 });
  const { data: organization, isLoading } = useGetMyOrganization();
  const isVerified = organization?.verificationStatus === 'approved';
  const available = useDiscoverListings({
    radiusKm: 10,
    dietaryTags: [],
    excludeAllergens: [],
    sortBy: 'expires_at',
    limit: 1,
  });
  const openClaims = useGetMyClaims({ statuses: ['claimed', 'accepted'], limit: 1 });

  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary.dashboard.recipientTitle}
        subtitle={dictionary.dashboard.recipientSubtitle}
        actions={
          isVerified ? (
            <Link
              href={ROUTES.DISCOVER}
              className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
            >
              {dictionary.nav.discover}
            </Link>
          ) : (
            <>
              <Link
                href={ROUTES.DISCOVER}
                className="inline-flex h-10 items-center rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-800 hover:bg-slate-50"
              >
                Browse Listings
              </Link>
              <Button disabled aria-describedby={CLAIM_BLOCKED_REASON_ID}>
                Claim Food
              </Button>
            </>
          )
        }
      />
      {!isLoading && (
        <VerificationStatusBanner
          organization={organization ?? null}
          descriptionId={isVerified ? undefined : CLAIM_BLOCKED_REASON_ID}
        />
      )}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Available Listings</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-slate-900">
            <Link href={ROUTES.DISCOVER} className="hover:underline">
              {available.data?.meta.totalItems ?? '–'}
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Active Claims</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-slate-900">
            <Link href={ROUTES.CLAIMS} className="hover:underline">
              {openClaims.data?.meta.totalItems ?? '–'}
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{dictionary.home.statsHandovers}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-700">
            <Link href={ROUTES.IMPACT} className="hover:underline">
              {impact.data ? formatNumber(impact.data.totalHandovers, locale) : '–'}
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

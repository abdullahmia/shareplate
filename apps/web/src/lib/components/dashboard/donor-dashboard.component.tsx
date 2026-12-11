'use client';

import { ClipboardList, Package, Plus } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ClaimStatusBadge } from '@/lib/components/claims/claim-status-badge.component';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ListingStatusBadge } from '@/lib/components/listings/listing-status-badge.component';
import { VerificationStatusBanner } from '@/lib/components/organizations/verification-status-banner.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyClaims } from '@/lib/services/claims/use-get-claims.service';
import { useGetMyImpact } from '@/lib/services/impact/use-impact.service';
import { useGetMyListings } from '@/lib/services/listings/use-get-my-listings.service';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Avatar } from '@/lib/ui/avatar.ui';
import { Button, buttonClassName } from '@/lib/ui/button.ui';
import { formatRelativeToNow } from '@/lib/utils/date.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { formatNumber } from '@/lib/utils/number.utils';
import { GettingStarted, ListingThumb, Panel, PanelRow, StatCard } from './dashboard-ui.component';

const POST_BLOCKED_REASON_ID = 'post-blocked-reason';

export function DonorDashboard() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const impact = useGetMyImpact({ page: 1, limit: 1 });
  const myListings = useGetMyListings({ tab: 'active', limit: 5 });
  const waitingClaims = useGetMyClaims({ statuses: ['claimed'], limit: 5 });
  const { data: organization, isLoading: isOrgLoading } = useGetMyOrganization();
  const isVerified = organization?.verificationStatus === 'approved';

  const num = (value: number | undefined) => (value === undefined ? '–' : formatNumber(value, locale));
  const tabCounts = myListings.data?.tabCounts;
  const hasPosted = tabCounts ? Object.values(tabCounts).some((count) => count > 0) : false;
  const listings = myListings.data?.items ?? [];
  const claims = waitingClaims.data?.items ?? [];

  return (
    <div>
      <PageHeader
        title={dictionary.dashboard.donorTitle}
        subtitle={dictionary.dashboard.donorSubtitle}
        actions={
          isVerified ? (
            <Link href={ROUTES.NEW_LISTING} className={buttonClassName()}>
              <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
              {dictionary.nav.postFood}
            </Link>
          ) : (
            <Button disabled aria-describedby={POST_BLOCKED_REASON_ID}>
              <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
              {dictionary.nav.postFood}
            </Button>
          )
        }
      />

      {!isOrgLoading && (
        <div className="mb-6">
          <VerificationStatusBanner
            organization={organization ?? null}
            orgRole="donor"
            descriptionId={isVerified ? undefined : POST_BLOCKED_REASON_ID}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Active listings" value={num(tabCounts?.active)} href={ROUTES.LISTINGS} />
        <StatCard
          label="Claims to review"
          value={num(waitingClaims.data?.meta.totalItems)}
          hint="Waiting for you to accept"
          href={ROUTES.CLAIMS}
        />
        <StatCard label={dictionary.home.statsMeals} value={num(impact.data?.totalMeals)} href={ROUTES.IMPACT} accent />
        <StatCard
          label={dictionary.home.statsKg}
          value={num(impact.data ? Math.round(impact.data.totalKg) : undefined)}
          unit={dictionary.home.kgUnit}
          href={ROUTES.IMPACT}
        />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel
            title="Claims waiting for you"
            description="Accept a claim to share the pickup address with that organization"
            action={claims.length ? { href: ROUTES.CLAIMS, label: 'All claims' } : undefined}
          >
            {claims.length ? (
              <ul className="divide-y divide-stone-900/8">
                {claims.map((claim) => (
                  <PanelRow
                    key={claim.id}
                    href={ROUTES.CLAIM_DETAIL(claim.id)}
                    leading={<Avatar name={claim.organization.name} className="h-10 w-10" />}
                    title={claim.organization.name}
                    meta={`${formatNumber(claim.quantity, locale)} ${localizedName(claim.listing.unit, locale)} of ${claim.listing.title} · ${formatRelativeToNow(claim.createdAt)}`}
                    aside={<ClaimStatusBadge status={claim.status} />}
                  />
                ))}
              </ul>
            ) : (
              <EmptyState
                variant="inline"
                icon={ClipboardList}
                title="No claims waiting"
                description="When a verified organization claims your food, it shows up here for you to accept."
              />
            )}
          </Panel>

          <Panel
            title="Your active listings"
            action={listings.length ? { href: ROUTES.LISTINGS, label: 'All listings' } : undefined}
          >
            {listings.length ? (
              <ul className="divide-y divide-stone-900/8">
                {listings.map((listing) => (
                  <PanelRow
                    key={listing.id}
                    href={ROUTES.LISTING_DETAIL(listing.id)}
                    leading={<ListingThumb photo={listing.photos[0]} title={listing.title} />}
                    title={listing.title}
                    meta={`${formatNumber(listing.remainingQuantity, locale)} of ${formatNumber(listing.quantity, locale)} ${localizedName(listing.unit, locale)} left · ${localizedName(listing.area, locale)} · expires ${formatRelativeToNow(listing.expiresAt)}`}
                    aside={
                      <span className="flex items-center gap-3">
                        {listing.pendingClaims > 0 ? (
                          <span className="hidden font-mono text-xs tabular-nums text-stone-500 sm:inline">
                            {listing.pendingClaims} pending
                          </span>
                        ) : null}
                        <ListingStatusBadge status={listing.status} />
                      </span>
                    }
                  />
                ))}
              </ul>
            ) : (
              <EmptyState
                variant="inline"
                icon={Package}
                title="Nothing listed right now"
                description="Post what you have, with quantity, safety details and a pickup window."
                action={
                  isVerified ? (
                    <Link href={ROUTES.NEW_LISTING} className={buttonClassName({ variant: 'outline', size: 'sm' })}>
                      {dictionary.nav.postFood}
                    </Link>
                  ) : (
                    <Link href={ROUTES.VERIFICATION} className={buttonClassName({ variant: 'outline', size: 'sm' })}>
                      {dictionary.nav.verification}
                    </Link>
                  )
                }
              />
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {!hasPosted ? (
            <GettingStarted
              title="Get started"
              steps={[
                {
                  label: 'Read the food-safety guidelines',
                  description: 'What can be shared, and how to store and label it',
                  href: ROUTES.PUBLIC.FOOD_SAFETY,
                  done: false,
                },
                {
                  label: 'Verify your account',
                  description: 'An administrator reviews your details before you can post surplus food',
                  href: ROUTES.VERIFICATION,
                  done: isVerified,
                },
                {
                  label: 'Post your first listing',
                  description: 'Three short steps: food, safety and timing, pickup',
                  href: ROUTES.NEW_LISTING,
                  done: hasPosted,
                },
              ]}
            />
          ) : null}

          <section className="rounded-xl bg-paper p-5">
            <h2 className="text-sm font-medium text-stone-900">Before every handover</h2>
            <p className="mt-1 text-[13px] leading-5 text-stone-600">
              Ask the collector for their one-time code and enter it on the claim. Food is counted only once the code
              matches.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

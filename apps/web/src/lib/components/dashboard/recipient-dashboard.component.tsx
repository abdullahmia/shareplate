'use client';

import { BadgeCheck, ClipboardList, Compass } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ClaimStatusBadge } from '@/lib/components/claims/claim-status-badge.component';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { VerificationStatusBanner } from '@/lib/components/organizations/verification-status-banner.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyClaims } from '@/lib/services/claims/use-get-claims.service';
import { useGetMyImpact } from '@/lib/services/impact/use-impact.service';
import { useDiscoverListings } from '@/lib/services/listings/use-discover-listings.service';
import { useGetMyOrganization } from '@/lib/services/organizations/use-get-my-organization.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button, buttonClassName } from '@/lib/ui/button.ui';
import { formatRelativeToNow } from '@/lib/utils/date.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { formatNumber } from '@/lib/utils/number.utils';
import { GettingStarted, ListingThumb, Panel, PanelRow, StatCard } from './dashboard-ui.component';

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
    limit: 4,
  });
  const openClaims = useGetMyClaims({ statuses: ['claimed', 'accepted'], limit: 5 });

  const num = (value: number | undefined) => (value === undefined ? '–' : formatNumber(value, locale));
  const nearby = available.data?.items ?? [];
  const claims = openClaims.data?.items ?? [];
  const hasClaimed = (impact.data?.totalHandovers ?? 0) > 0 || claims.length > 0;

  return (
    <div>
      <PageHeader
        title={dictionary.dashboard.recipientTitle}
        subtitle={dictionary.dashboard.recipientSubtitle}
        actions={
          isVerified ? (
            <Link href={ROUTES.DISCOVER} className={buttonClassName()}>
              <Compass aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
              {dictionary.nav.discover}
            </Link>
          ) : (
            <>
              <Link href={ROUTES.DISCOVER} className={buttonClassName({ variant: 'outline' })}>
                Browse listings
              </Link>
              <Button disabled aria-describedby={CLAIM_BLOCKED_REASON_ID}>
                Claim food
              </Button>
            </>
          )
        }
      />

      {!isLoading && (
        <div className="mb-6">
          <VerificationStatusBanner
            organization={organization ?? null}
            descriptionId={isVerified ? undefined : CLAIM_BLOCKED_REASON_ID}
          />
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Available nearby"
          value={num(available.data?.meta.totalItems)}
          hint="Within 10 km"
          href={ROUTES.DISCOVER}
        />
        <StatCard label="Active claims" value={num(openClaims.data?.meta.totalItems)} href={ROUTES.CLAIMS} />
        <StatCard
          label={dictionary.home.statsHandovers}
          value={num(impact.data?.totalHandovers)}
          href={ROUTES.IMPACT}
          accent
        />
        <StatCard label="Meals received" value={num(impact.data?.totalMeals)} href={ROUTES.IMPACT} />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <Panel
            title="Food available now"
            description="Expiring soonest first. Exact addresses are shared once a donor accepts your claim"
            action={nearby.length ? { href: ROUTES.DISCOVER, label: 'See all' } : undefined}
          >
            {nearby.length ? (
              <ul className="divide-y divide-stone-900/8">
                {nearby.map((listing) => (
                  <PanelRow
                    key={listing.id}
                    href={ROUTES.LISTING_DETAIL(listing.id)}
                    leading={<ListingThumb photo={listing.photos[0]} title={listing.title} />}
                    title={listing.title}
                    meta={
                      <>
                        {listing.donorName}
                        {listing.donorVerified ? (
                          <BadgeCheck
                            aria-label="Verified donor"
                            strokeWidth={1.5}
                            className="mx-1 inline h-3.5 w-3.5 -translate-y-px text-emerald-700"
                          />
                        ) : null}
                        {' · '}
                        {localizedName(listing.area, locale)}
                        {listing.distanceKm !== null ? ` · ${listing.distanceKm.toFixed(1)} km` : ''}
                      </>
                    }
                    aside={
                      <span className="text-right">
                        <span className="block text-sm font-medium tabular-nums text-stone-900">
                          {formatNumber(listing.remainingQuantity, locale)} {localizedName(listing.unit, locale)}
                        </span>
                        <span className="block text-xs text-stone-500">expires {formatRelativeToNow(listing.expiresAt)}</span>
                      </span>
                    }
                  />
                ))}
              </ul>
            ) : (
              <EmptyState
                variant="inline"
                icon={Compass}
                title="No food listed nearby right now"
                description="Save a search alert on Discover and we'll tell you when matching food is posted."
                action={
                  <Link href={ROUTES.DISCOVER} className={buttonClassName({ variant: 'outline', size: 'sm' })}>
                    {dictionary.nav.discover}
                  </Link>
                }
              />
            )}
          </Panel>

          <Panel
            title="Your active claims"
            action={claims.length ? { href: ROUTES.CLAIMS, label: 'All claims' } : undefined}
          >
            {claims.length ? (
              <ul className="divide-y divide-stone-900/8">
                {claims.map((claim) => (
                  <PanelRow
                    key={claim.id}
                    href={ROUTES.CLAIM_DETAIL(claim.id)}
                    leading={<ListingThumb photo={claim.listing.photo} title={claim.listing.title} />}
                    title={claim.listing.title}
                    meta={`${formatNumber(claim.quantity, locale)} ${localizedName(claim.listing.unit, locale)} from ${claim.listing.donorName} · ${localizedName(claim.listing.area, locale)}`}
                    aside={<ClaimStatusBadge status={claim.status} />}
                  />
                ))}
              </ul>
            ) : (
              <EmptyState
                variant="inline"
                icon={ClipboardList}
                title="No open claims"
                description="Claims you make show here until the food is collected."
              />
            )}
          </Panel>
        </div>

        <div className="min-w-0 space-y-6">
          {!isVerified || !hasClaimed ? (
            <GettingStarted
              title="Get started"
              steps={[
                {
                  label: 'Verify your organization',
                  description: 'An administrator reviews your documents before you can claim',
                  href: ROUTES.VERIFICATION,
                  done: isVerified,
                },
                {
                  label: 'Find food near you',
                  description: 'Filter by area, category, diet and pickup time',
                  href: ROUTES.DISCOVER,
                  done: hasClaimed,
                },
                {
                  label: 'Collect with your one-time code',
                  description: 'Show the code to the donor at pickup to confirm the handover',
                  href: ROUTES.CLAIMS,
                  done: (impact.data?.totalHandovers ?? 0) > 0,
                },
              ]}
            />
          ) : null}

          <section className="rounded-xl bg-paper p-5">
            <h2 className="text-sm font-medium text-stone-900">At pickup</h2>
            <p className="mt-1 text-[13px] leading-5 text-stone-600">
              Your handover code is on the claim page. Show it only once the food is in your hands; it works once.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}

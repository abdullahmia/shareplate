'use client';

import Link from 'next/link';
import * as React from 'react';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyImpact } from '@/lib/services/impact/use-impact.service';
import { useGetMyListings } from '@/lib/services/listings/use-get-my-listings.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';
import { formatNumber } from '@/lib/utils/number.utils';

export function DonorDashboard() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const impact = useGetMyImpact({ page: 1, limit: 1 });
  const myListings = useGetMyListings({ tab: 'active', limit: 1 });

  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary.dashboard.donorTitle}
        subtitle={dictionary.dashboard.donorSubtitle}
        actions={
          <Link
            href={ROUTES.NEW_LISTING}
            className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
          >
            + {dictionary.nav.postFood}
          </Link>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Active Listings</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-slate-900">
            <Link href={ROUTES.LISTINGS} className="hover:underline">
              {myListings.data?.tabCounts.active ?? '–'}
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Pending Claims</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-slate-900">0</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{dictionary.home.statsMeals}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-700">
            <Link href={ROUTES.IMPACT} className="hover:underline">
              {impact.data ? formatNumber(impact.data.totalMeals, locale) : '–'}
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

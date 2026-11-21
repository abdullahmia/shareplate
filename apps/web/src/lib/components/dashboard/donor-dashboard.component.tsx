'use client';

import { Plus } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetMyImpact } from '@/lib/services/impact/use-impact.service';
import { useGetMyListings } from '@/lib/services/listings/use-get-my-listings.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { buttonClassName } from '@/lib/ui/button.ui';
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
            className={buttonClassName()}
          >
            <Plus aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
            {dictionary.nav.postFood}
          </Link>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-stone-600">Active listings</CardTitle>
          </CardHeader>
          <CardContent className="font-display text-3xl font-medium tabular-nums text-stone-900">
            <Link href={ROUTES.LISTINGS} className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
              {myListings.data?.tabCounts.active ?? '–'}
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-stone-600">Pending claims</CardTitle>
          </CardHeader>
          <CardContent className="font-display text-3xl font-medium tabular-nums text-stone-900">0</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="text-stone-600">{dictionary.home.statsMeals}</CardTitle>
          </CardHeader>
          <CardContent className="font-display text-3xl font-medium tabular-nums text-emerald-700">
            <Link href={ROUTES.IMPACT} className="rounded-sm underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600">
              {impact.data ? formatNumber(impact.data.totalMeals, locale) : '–'}
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

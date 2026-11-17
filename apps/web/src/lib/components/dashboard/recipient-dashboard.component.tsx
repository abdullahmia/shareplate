'use client';

import Link from 'next/link';
import * as React from 'react';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useUiStore } from '@/lib/stores/ui.store';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';

export function RecipientDashboard() {
  const dictionary = useUiStore((s) => s.dictionary);

  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary.dashboard.recipientTitle}
        subtitle={dictionary.dashboard.recipientSubtitle}
        actions={
          <Link
            href={ROUTES.DISCOVER}
            className="inline-flex h-10 items-center rounded-lg bg-emerald-600 px-4 text-sm font-medium text-white hover:bg-emerald-700"
          >
            {dictionary.nav.discover}
          </Link>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Nearby Available Listings</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-slate-900">0</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Active Claims</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-slate-900">0</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>{dictionary.home.statsHandovers}</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-700">0</CardContent>
        </Card>
      </div>
    </div>
  );
}

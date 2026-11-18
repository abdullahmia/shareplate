'use client';

import Link from 'next/link';
import * as React from 'react';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetVerificationQueue } from '@/lib/services/admin/use-get-verification-queue.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Card, CardContent, CardHeader, CardTitle } from '@/lib/ui/card.ui';

export function AdminDashboard() {
  const dictionary = useUiStore((s) => s.dictionary);
  const { data: pendingVerifications } = useGetVerificationQueue({
    status: 'pending',
    page: 1,
    limit: 1,
  });

  return (
    <div className="space-y-6">
      <PageHeader
        title={dictionary.dashboard.adminTitle}
        subtitle={dictionary.dashboard.adminSubtitle}
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <Card>
          <CardHeader>
            <CardTitle>Pending Verifications</CardTitle>
          </CardHeader>
          <CardContent>
            <Link
              href={ROUTES.ADMIN.VERIFICATIONS}
              className="text-2xl font-bold text-amber-600 hover:underline"
            >
              {pendingVerifications?.meta.totalItems ?? 0}
            </Link>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Open Reports</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-red-600">0</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Avg Time-to-Claim</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-emerald-700">&lt; 30m</CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Completion Rate</CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-slate-900">100%</CardContent>
        </Card>
      </div>
    </div>
  );
}

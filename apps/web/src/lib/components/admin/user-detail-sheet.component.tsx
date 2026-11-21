'use client';

import type { ReportCategory, ReportStatus } from '@shareplate/common';
import Link from 'next/link';
import * as React from 'react';
import { DetailList } from '@/lib/components/common/detail-list.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { auditActionMeta, USER_STATUS_META } from '@/lib/constants/admin.constants';
import { VERIFICATION_STATUS_META } from '@/lib/constants/organizations.constants';
import { REPORT_CATEGORY_LABELS, REPORT_STATUS_META } from '@/lib/constants/reports.constants';
import { ROLE_LABELS } from '@/lib/constants/roles.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetAdminUser } from '@/lib/services/admin/use-admin.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Badge } from '@/lib/ui/badge.ui';
import { Button } from '@/lib/ui/button.ui';
import { Sheet } from '@/lib/ui/sheet.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { formatNumber } from '@/lib/utils/number.utils';
import { ModerateUserDialog } from './moderate-user-dialog.component';

export interface UserDetailSheetProps {
  userId: string | null;
  onClose: () => void;
}

/** The moderation drawer (FR-53): one account in full, with suspend and reactivate actions. */
export function UserDetailSheet({ userId, onClose }: UserDetailSheetProps) {
  const locale = useUiStore((s) => s.locale);
  const viewerId = useSessionStore((s) => s.user?.id);
  const { data: user, isLoading, isError, error, refetch } = useGetAdminUser(userId);
  const [mode, setMode] = React.useState<'suspend' | 'reactivate' | null>(null);

  const restricted = user?.status === 'suspended' || user?.status === 'banned';
  const canSanction =
    user && user.role !== 'admin' && user.id !== viewerId && !user.anonymized && user.status !== 'deactivated' && user.status !== 'banned';

  return (
    <Sheet open={Boolean(userId)} onOpenChange={(open) => !open && onClose()} title={user?.name ?? 'User'} size="lg">
      {isLoading || !user ? (
        isError ? (
          <ErrorState message={extractFormErrorMessage(error, 'Could not load this user')} onRetry={() => void refetch()} />
        ) : (
          <LoadingSkeleton rows={6} />
        )
      ) : (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={USER_STATUS_META[user.status].variant}>{USER_STATUS_META[user.status].label}</Badge>
            <Badge variant="neutral">{ROLE_LABELS[user.role].en}</Badge>
            {user.openReports > 0 && <Badge variant="warning">{user.openReports} open report{user.openReports === 1 ? '' : 's'}</Badge>}
          </div>

          {(canSanction || restricted) && (
            <div className="flex flex-wrap gap-2">
              {canSanction && (
                <Button variant="destructive" size="sm" onClick={() => setMode('suspend')}>
                  {user.status === 'suspended' ? 'Ban account' : 'Suspend or ban'}
                </Button>
              )}
              {restricted && (
                <Button size="sm" onClick={() => setMode('reactivate')}>
                  Reactivate account
                </Button>
              )}
            </div>
          )}

          <DetailList
            items={[
              { label: 'Email', value: user.email ?? '—' },
              { label: 'Phone', value: user.phone ?? '—' },
              { label: 'Joined', value: formatLocalDateTime(user.createdAt, locale) },
              { label: 'Language', value: user.language === 'bn' ? 'Bangla' : 'English' },
            ]}
          />

          {user.organization && (
            <section aria-labelledby="user-org-title" className="space-y-2">
              <h3 id="user-org-title" className="text-sm font-medium text-stone-900">
                Organization
              </h3>
              <div className="rounded-lg border border-stone-200 p-3 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Link href={ROUTES.ADMIN.VERIFICATION_DETAIL(user.organization.id)} className="font-medium text-stone-900 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
                    {user.organization.name}
                  </Link>
                  <Badge variant={VERIFICATION_STATUS_META[user.organization.verificationStatus].variant}>
                    {VERIFICATION_STATUS_META[user.organization.verificationStatus].label}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-stone-500">
                  Reg. No. {user.organization.registrationNumber}
                  {user.organization.areaName ? ` · ${user.organization.areaName}` : ''}
                </p>
              </div>
            </section>
          )}

          <section aria-labelledby="user-activity-title" className="space-y-2">
            <h3 id="user-activity-title" className="text-sm font-medium text-stone-900">
              Activity
            </h3>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {[
                { label: 'Listings', value: `${formatNumber(user.stats.listingsTotal, locale)} (${formatNumber(user.stats.listingsActive, locale)} active)` },
                { label: 'Claims', value: `${formatNumber(user.stats.claimsTotal, locale)} (${formatNumber(user.stats.claimsOpen, locale)} open)` },
                { label: 'Handovers', value: formatNumber(user.stats.completedHandovers, locale) },
                {
                  label: 'Rating',
                  value: user.stats.averageRating === null ? 'No ratings' : `${user.stats.averageRating} / 5 (${user.stats.ratingCount})`,
                },
                { label: 'Reports filed', value: formatNumber(user.stats.reportsFiled, locale) },
                { label: 'Reports against', value: formatNumber(user.stats.reportsAgainst, locale) },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg bg-stone-50 p-3">
                  <dt className="text-xs text-stone-500">{stat.label}</dt>
                  <dd className="mt-0.5 text-sm font-medium tabular-nums text-stone-900">{stat.value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="user-reports-title" className="space-y-2">
            <h3 id="user-reports-title" className="text-sm font-medium text-stone-900">
              Reports against this user
            </h3>
            {user.recentReports.length === 0 ? (
              <p className="text-sm text-stone-500">No reports.</p>
            ) : (
              <ul className="divide-y divide-stone-100 rounded-lg border border-stone-200">
                {user.recentReports.map((report) => (
                  <li key={report.id} className="flex items-center justify-between gap-3 p-3 text-sm">
                    <span className="min-w-0">
                      <Link href={ROUTES.ADMIN.REPORT_DETAIL(report.id)} className="font-medium text-stone-900 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
                        {REPORT_CATEGORY_LABELS[report.category as ReportCategory] ?? report.category}
                      </Link>
                      <span className="block text-xs text-stone-500">
                        by {report.reporterName} · {formatLocalDateTime(report.createdAt, locale)}
                      </span>
                    </span>
                    <Badge variant={REPORT_STATUS_META[report.status as ReportStatus]?.variant ?? 'neutral'}>
                      {REPORT_STATUS_META[report.status as ReportStatus]?.label ?? report.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="user-actions-title" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 id="user-actions-title" className="text-sm font-medium text-stone-900">
                Admin actions
              </h3>
              <Link href={`${ROUTES.ADMIN.AUDIT_LOGS}?targetId=${user.id}`} className="text-xs font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
                Full audit trail
              </Link>
            </div>
            {user.recentActions.length === 0 ? (
              <p className="text-sm text-stone-500">No admin actions yet.</p>
            ) : (
              <ul className="space-y-2">
                {user.recentActions.map((entry) => {
                  const meta = auditActionMeta(entry.action);
                  return (
                    <li key={entry.id} className="rounded-lg border border-stone-200 p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge variant={meta.variant}>{meta.label}</Badge>
                        <span className="text-xs text-stone-500">
                          {entry.actorName} · {formatLocalDateTime(entry.createdAt, locale)}
                        </span>
                      </div>
                      {entry.reason && <p className="mt-1.5 text-stone-700">{entry.reason}</p>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {mode && <ModerateUserDialog user={user} mode={mode} open onOpenChange={(open) => !open && setMode(null)} />}
        </div>
      )}
    </Sheet>
  );
}

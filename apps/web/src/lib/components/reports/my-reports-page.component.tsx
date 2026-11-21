'use client';

import { Flag } from 'lucide-react';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TablePagination } from '@/lib/components/common/table-pagination.component';
import { REPORT_CATEGORY_LABELS, REPORT_STATUS_META } from '@/lib/constants/reports.constants';
import { useGetMyReports } from '@/lib/services/reports/use-reports.service';
import { useUiStore } from '@/lib/stores/ui.store';
import { Badge } from '@/lib/ui/badge.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

/** `/reports`: the reports the user filed and what came of them (FR-44, FR-45). */
export function MyReportsPage() {
  const locale = useUiStore((s) => s.locale);
  const [page, setPage] = React.useState(1);
  const { data, isLoading, isError, error, refetch } = useGetMyReports({ page, limit: 20 });

  return (
    <div className="space-y-6">
      <PageHeader title="My reports" subtitle="Problems you reported to the Shareplate team and their outcome." />
      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : isError || !data ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load your reports')} onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={Flag}
          title="No reports yet"
          description="Use “Report a problem” on a listing, claim or profile if something goes wrong."
        />
      ) : (
        <>
          <ul aria-label="My reports" className="space-y-3">
            {data.items.map((report) => {
              const meta = REPORT_STATUS_META[report.status];
              return (
                <li key={report.id} className="space-y-1.5 rounded-xl border border-stone-200 bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-stone-900">
                      {REPORT_CATEGORY_LABELS[report.category]}
                      {report.targetLabel ? <span className="font-normal text-stone-600"> · {report.targetLabel}</span> : null}
                    </p>
                    <Badge variant={meta.variant}>{meta.label}</Badge>
                  </div>
                  <p className="text-sm text-stone-700">{report.description}</p>
                  <p className="text-xs text-stone-500">
                    Sent {formatLocalDateTime(report.createdAt, locale)}
                    {report.evidenceCount > 0 ? ` · ${report.evidenceCount} photo${report.evidenceCount === 1 ? '' : 's'}` : ''}
                    {report.reviewedAt && (report.status === 'resolved' || report.status === 'dismissed')
                      ? ` · Reviewed ${formatLocalDateTime(report.reviewedAt, locale)}: ${report.actionTaken ? 'action taken' : 'no action needed'}`
                      : ''}
                  </p>
                </li>
              );
            })}
          </ul>
          {data.meta.totalPages > 1 && (
            <TablePagination page={page} totalPages={data.meta.totalPages} onPageChange={setPage} />
          )}
        </>
      )}
    </div>
  );
}

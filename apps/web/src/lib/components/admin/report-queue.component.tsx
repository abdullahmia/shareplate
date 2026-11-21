'use client';

import { REPORT_CATEGORIES, type ReportCategory, type ReportStatus } from '@shareplate/common';
import { AlertTriangle } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { DataTable } from '@/lib/components/common/data-table.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FilterSelect } from '@/lib/components/common/filter-select.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TablePagination } from '@/lib/components/common/table-pagination.component';
import { REPORT_CATEGORY_LABELS, REPORT_STATUS_META } from '@/lib/constants/reports.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useTableParams } from '@/lib/hooks/use-table-params.hook';
import { useGetAdminReports } from '@/lib/services/reports/use-reports.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { AdminReport } from '@/lib/types/reports.types';
import { Badge } from '@/lib/ui/badge.ui';
import { buttonClassName } from '@/lib/ui/button.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

const STATUS_FILTERS: { value: ReportStatus | ''; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'under_review', label: 'Under review' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
  { value: '', label: 'All statuses' },
];

const CATEGORY_FILTERS: { value: ReportCategory | ''; label: string }[] = [
  { value: '', label: 'All categories' },
  ...REPORT_CATEGORIES.map((value) => ({ value, label: REPORT_CATEGORY_LABELS[value] })),
];

/** `/admin/reports`: the moderation queue, food safety first (FR-46). */
export function ReportQueue() {
  const locale = useUiStore((s) => s.locale);
  const { page, limit, setPage } = useTableParams(20);
  const [status, setStatus] = React.useState<ReportStatus | ''>('open');
  const [category, setCategory] = React.useState<ReportCategory | ''>('');
  const { data, isLoading, isError, error, refetch } = useGetAdminReports({
    status: status || undefined,
    category: category || undefined,
    page,
    limit,
  });

  const columns = [
    {
      key: 'category',
      header: 'Report',
      render: (row: AdminReport) => (
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            {row.priority && (
              <Badge variant="danger">
                <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
                Priority
              </Badge>
            )}
            <Link href={ROUTES.ADMIN.REPORT_DETAIL(row.id)} className="font-medium text-stone-900 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
              {REPORT_CATEGORY_LABELS[row.category]}
            </Link>
          </div>
          <p className="line-clamp-1 max-w-xs text-xs text-stone-500">{row.description}</p>
        </div>
      ),
    },
    {
      key: 'target',
      header: 'Against',
      render: (row: AdminReport) => (
        <span className="text-stone-700">
          {row.targetUserName ?? '—'}
          {row.targetLabel && row.targetType !== 'user' && <span className="block text-xs text-stone-500">{row.targetLabel}</span>}
        </span>
      ),
    },
    {
      key: 'reporter',
      header: 'Reported by',
      render: (row: AdminReport) => <span className="text-stone-700">{row.reporter.name}</span>,
    },
    {
      key: 'evidence',
      header: 'Photos',
      render: (row: AdminReport) => row.evidenceCount,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: AdminReport) => {
        const meta = REPORT_STATUS_META[row.status];
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      key: 'created',
      header: 'Received',
      render: (row: AdminReport) => formatLocalDateTime(row.createdAt, locale),
    },
    {
      key: 'action',
      header: '',
      render: (row: AdminReport) => (
        <Link
          href={ROUTES.ADMIN.REPORT_DETAIL(row.id)}
          className={buttonClassName({ variant: 'outline', size: 'sm' })}
        >
          Review
        </Link>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Issue and food-safety reports"
        subtitle="Open reports first, food safety problems at the top, oldest first."
      />
      <div className="flex flex-wrap gap-2">
        <FilterSelect
          label="Filter by status"
          value={status}
          options={STATUS_FILTERS}
          onChange={(value) => {
            setStatus(value as ReportStatus | '');
            setPage(1);
          }}
        />
        <FilterSelect
          label="Filter by category"
          value={category}
          options={CATEGORY_FILTERS}
          onChange={(value) => {
            setCategory(value as ReportCategory | '');
            setPage(1);
          }}
        />
      </div>
      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : isError ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load reports')} onRetry={() => void refetch()} />
      ) : (
        <>
          <DataTable
            columns={columns}
            data={data?.items ?? []}
            rowKey={(row) => row.id}
            emptyTitle="No reports here"
            emptyDescription="Reports matching these filters will appear here."
          />
          {data && data.meta.totalPages > 1 && (
            <TablePagination page={page} totalPages={data.meta.totalPages} onPageChange={setPage} />
          )}
        </>
      )}
    </div>
  );
}

'use client';

import { type OrganizationRole, type VerificationStatus } from '@shareplate/common';
import Link from 'next/link';
import * as React from 'react';
import { DataTable } from '@/lib/components/common/data-table.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FilterSelect } from '@/lib/components/common/filter-select.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TablePagination } from '@/lib/components/common/table-pagination.component';
import { VerifiedBadge } from '@/lib/components/organizations/verified-badge.component';
import {
  ORGANIZATION_TYPE_LABELS,
  VERIFICATION_STATUS_META,
} from '@/lib/constants/organizations.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useTableParams } from '@/lib/hooks/use-table-params.hook';
import { useGetVerificationQueue } from '@/lib/services/admin/use-get-verification-queue.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { VerificationQueueItem } from '@/lib/types/organizations.types';
import { Badge } from '@/lib/ui/badge.ui';
import { buttonClassName } from '@/lib/ui/button.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

const STATUS_FILTERS: { value: VerificationStatus | ''; label: string }[] = [
  { value: 'pending', label: 'Pending review' },
  { value: 'info_requested', label: 'Info requested' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
  { value: '', label: 'All statuses' },
];

const ROLE_FILTERS: { value: OrganizationRole | ''; label: string }[] = [
  { value: '', label: 'All organizations' },
  { value: 'recipient', label: 'Recipient orgs' },
  { value: 'donor', label: 'Business Donors' },
];

/**
 * Admin verification queue filterable by status and organization role (FR-10).
 */
export function VerificationQueue() {
  const locale = useUiStore((s) => s.locale);
  const { page, limit, setPage } = useTableParams(20);
  const [status, setStatus] = React.useState<VerificationStatus | ''>('pending');
  const [orgRole, setOrgRole] = React.useState<OrganizationRole | ''>('');

  const { data, isLoading, isError, error, refetch } = useGetVerificationQueue({
    status: status || undefined,
    orgRole: orgRole || undefined,
    page,
    limit,
  });

  const columns = [
    {
      key: 'organization',
      header: 'Organization',
      render: (row: VerificationQueueItem) => (
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={ROUTES.ADMIN.VERIFICATION_DETAIL(row.id)}
            className="font-medium text-stone-900 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900"
          >
            {row.name}
          </Link>
          {row.verifiedBadge && <VerifiedBadge orgRole={row.orgRole} />}
        </div>
      ),
    },
    {
      key: 'type',
      header: 'Type',
      render: (row: VerificationQueueItem) => (
        <span className="text-stone-700">
          {ORGANIZATION_TYPE_LABELS[row.orgType]}
          <span className="block text-xs text-stone-500">
            {row.orgRole === 'recipient' ? 'Recipient' : 'Business donor'}
          </span>
        </span>
      ),
    },
    {
      key: 'owner',
      header: 'Submitted by',
      render: (row: VerificationQueueItem) => (
        <span className="text-stone-700">
          {row.owner.name}
          <span className="block text-xs text-stone-500">{row.owner.email ?? row.owner.phone}</span>
        </span>
      ),
    },
    {
      key: 'documents',
      header: 'Docs',
      render: (row: VerificationQueueItem) => row.documentCount,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: VerificationQueueItem) => {
        const meta = VERIFICATION_STATUS_META[row.verificationStatus];
        return <Badge variant={meta.variant}>{meta.label}</Badge>;
      },
    },
    {
      key: 'updated',
      header: 'Last Updated',
      render: (row: VerificationQueueItem) => formatLocalDateTime(row.updatedAt, locale),
    },
    {
      key: 'action',
      header: '',
      render: (row: VerificationQueueItem) => (
        <Link
          href={ROUTES.ADMIN.VERIFICATION_DETAIL(row.id)}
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
        title="Organization verification queue"
        subtitle="Review recipient organizations and business donors, oldest submissions first."
      />

      <div className="flex flex-wrap gap-2">
        <FilterSelect
          label="Filter by status"
          value={status}
          options={STATUS_FILTERS}
          onChange={(value) => {
            setStatus(value as VerificationStatus | '');
            setPage(1);
          }}
        />
        <FilterSelect
          label="Filter by organization role"
          value={orgRole}
          options={ROLE_FILTERS}
          onChange={(value) => {
            setOrgRole(value as OrganizationRole | '');
            setPage(1);
          }}
        />
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={5} />
      ) : isError ? (
        <ErrorState
          message={extractFormErrorMessage(error, 'Could not load the verification queue')}
          onRetry={() => void refetch()}
        />
      ) : (
        <>
          <DataTable
            columns={columns}
            data={data?.items ?? []}
            rowKey={(row) => row.id}
            emptyTitle="No organizations to review"
            emptyDescription="Submissions matching these filters will appear here."
          />
          {data && data.meta.totalPages > 1 && (
            <TablePagination page={page} totalPages={data.meta.totalPages} onPageChange={setPage} />
          )}
        </>
      )}
    </div>
  );
}

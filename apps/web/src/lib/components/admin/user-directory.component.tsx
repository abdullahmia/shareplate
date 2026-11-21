'use client';

import { USER_ROLES, USER_STATUSES, type UserRole, type UserStatus } from '@shareplate/common';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { DataTable } from '@/lib/components/common/data-table.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FilterSelect } from '@/lib/components/common/filter-select.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TablePagination } from '@/lib/components/common/table-pagination.component';
import { TableSearch } from '@/lib/components/common/table-search.component';
import { USER_STATUS_META } from '@/lib/constants/admin.constants';
import { VERIFICATION_STATUS_META } from '@/lib/constants/organizations.constants';
import { ROLE_LABELS } from '@/lib/constants/roles.constants';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value.hook';
import { useGetAdminUsers } from '@/lib/services/admin/use-admin.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { AdminUser } from '@/lib/types/admin.types';
import { Badge } from '@/lib/ui/badge.ui';
import { Button } from '@/lib/ui/button.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { UserDetailSheet } from './user-detail-sheet.component';

const PAGE_SIZE = 20;

const ROLE_FILTERS = [
  { value: '', label: 'All roles' },
  ...USER_ROLES.map((role) => ({ value: role, label: ROLE_LABELS[role].en })),
];

const STATUS_FILTERS = [
  { value: '', label: 'All statuses' },
  ...USER_STATUSES.map((status) => ({ value: status, label: USER_STATUS_META[status].label })),
];

/** `/admin/users`: search, inspect, suspend and reactivate accounts (FR-53). */
export function UserDirectory() {
  const locale = useUiStore((s) => s.locale);
  const [search, setSearch] = React.useState('');
  const [role, setRole] = React.useState<UserRole | ''>('');
  const [status, setStatus] = React.useState<UserStatus | ''>('');
  const [page, setPage] = React.useState(1);
  // `?userId=` opens one account's drawer, e.g. from the audit log
  const searchParams = useSearchParams();
  const [selectedId, setSelectedId] = React.useState<string | null>(searchParams.get('userId'));
  const q = useDebouncedValue(search.trim(), 300);

  React.useEffect(() => setPage(1), [q]);

  const { data, isLoading, isError, error, refetch } = useGetAdminUsers({
    q: q || undefined,
    role: role || undefined,
    status: status || undefined,
    page,
    limit: PAGE_SIZE,
  });

  const columns = [
    {
      key: 'user',
      header: 'User',
      render: (row: AdminUser) => (
        <div className="min-w-0">
          <button
            type="button"
            onClick={() => setSelectedId(row.id)}
            className="text-left font-medium text-stone-900 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900"
          >
            {row.name}
          </button>
          <p className="truncate text-xs text-stone-500">{row.email ?? row.phone ?? 'No contact on file'}</p>
        </div>
      ),
    },
    {
      key: 'role',
      header: 'Role',
      render: (row: AdminUser) => <span className="text-stone-700">{ROLE_LABELS[row.role].en}</span>,
    },
    {
      key: 'organization',
      header: 'Organization',
      render: (row: AdminUser) =>
        row.organizationName ? (
          <div className="space-y-1">
            <p className="text-stone-700">{row.organizationName}</p>
            {row.organizationStatus && (
              <Badge variant={VERIFICATION_STATUS_META[row.organizationStatus].variant}>
                {VERIFICATION_STATUS_META[row.organizationStatus].label}
              </Badge>
            )}
          </div>
        ) : (
          <span className="text-stone-400">—</span>
        ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: AdminUser) => (
        <div className="flex flex-wrap gap-1">
          <Badge variant={USER_STATUS_META[row.status].variant}>{USER_STATUS_META[row.status].label}</Badge>
          {row.openReports > 0 && <Badge variant="warning">{row.openReports} report{row.openReports === 1 ? '' : 's'}</Badge>}
        </div>
      ),
    },
    {
      key: 'joined',
      header: 'Joined',
      render: (row: AdminUser) => <span className="whitespace-nowrap text-stone-600">{formatLocalDateTime(row.createdAt, locale)}</span>,
    },
    {
      key: 'action',
      header: '',
      render: (row: AdminUser) => (
        <Button variant="outline" size="sm" onClick={() => setSelectedId(row.id)} aria-label={`View ${row.name}`}>
          View
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader title="Users" subtitle="Search accounts, review their activity and reports, and suspend or reactivate them." />
      <div className="flex flex-wrap gap-2">
        <TableSearch value={search} onChange={setSearch} placeholder="Search name, email, phone or organization" />
        <FilterSelect
          label="Filter by role"
          value={role}
          options={ROLE_FILTERS}
          onChange={(value) => {
            setRole(value as UserRole | '');
            setPage(1);
          }}
        />
        <FilterSelect
          label="Filter by status"
          value={status}
          options={STATUS_FILTERS}
          onChange={(value) => {
            setStatus(value as UserStatus | '');
            setPage(1);
          }}
        />
      </div>
      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load users')} onRetry={() => void refetch()} />
      ) : (
        <>
          <p className="text-sm text-stone-500" aria-live="polite">
            {data?.meta.totalItems ?? 0} account{data?.meta.totalItems === 1 ? '' : 's'}
          </p>
          <DataTable
            columns={columns}
            data={data?.items ?? []}
            rowKey={(row) => row.id}
            emptyTitle="No users found"
            emptyDescription="Try another name, email or filter."
          />
          {data && data.meta.totalPages > 1 && (
            <TablePagination page={page} totalPages={data.meta.totalPages} onPageChange={setPage} />
          )}
        </>
      )}
      <UserDetailSheet userId={selectedId} onClose={() => setSelectedId(null)} />
    </div>
  );
}

'use client';

import { LISTING_EDITABLE_STATUSES, LISTING_STATUSES, type ListingStatus } from '@shareplate/common';
import Link from 'next/link';
import * as React from 'react';
import { DataTable } from '@/lib/components/common/data-table.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FilterSelect } from '@/lib/components/common/filter-select.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TablePagination } from '@/lib/components/common/table-pagination.component';
import { TableSearch } from '@/lib/components/common/table-search.component';
import { ListingStatusBadge } from '@/lib/components/listings/listing-status-badge.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useDebouncedValue } from '@/lib/hooks/use-debounced-value.hook';
import { useGetAdminListings } from '@/lib/services/admin/use-admin.service';
import { useGetReferenceData } from '@/lib/services/reference-data/use-get-reference-data.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { AdminListing } from '@/lib/types/admin.types';
import { Badge } from '@/lib/ui/badge.ui';
import { Button, buttonClassName } from '@/lib/ui/button.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { formatNumber } from '@/lib/utils/number.utils';
import { RemoveListingDialog } from './remove-listing-dialog.component';

const PAGE_SIZE = 20;

const isEditable = (status: ListingStatus) => (LISTING_EDITABLE_STATUSES as readonly ListingStatus[]).includes(status);

/** `/admin/listings`: view, edit or remove any listing (FR-54). */
export function ListingModeration() {
  const locale = useUiStore((s) => s.locale);
  const listingStatusLabels = useUiStore((s) => s.dictionary.status.listing);
  const statusFilters = [
    { value: '', label: 'All statuses' },
    ...LISTING_STATUSES.map((value) => ({ value, label: listingStatusLabels[value] })),
  ];
  const { data: referenceData } = useGetReferenceData();
  const [search, setSearch] = React.useState('');
  const [status, setStatus] = React.useState<ListingStatus | ''>('');
  const [areaId, setAreaId] = React.useState('');
  const [categoryId, setCategoryId] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [removing, setRemoving] = React.useState<AdminListing | null>(null);
  const q = useDebouncedValue(search.trim(), 300);

  React.useEffect(() => setPage(1), [q]);

  const { data, isLoading, isError, error, refetch } = useGetAdminListings({
    q: q || undefined,
    status: status || undefined,
    areaId: areaId || undefined,
    categoryId: categoryId || undefined,
    page,
    limit: PAGE_SIZE,
  });

  const columns = [
    {
      key: 'listing',
      header: 'Listing',
      render: (row: AdminListing) => (
        <div className="min-w-0 space-y-0.5">
          <Link href={ROUTES.LISTING_DETAIL(row.id)} className="font-medium text-stone-900 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
            {row.title}
          </Link>
          <p className="text-xs text-stone-500">
            {row.categoryName} · {row.area.nameEn}
          </p>
          {row.openReports > 0 && <Badge variant="warning">{row.openReports} open report{row.openReports === 1 ? '' : 's'}</Badge>}
        </div>
      ),
    },
    {
      key: 'donor',
      header: 'Donor',
      render: (row: AdminListing) => (
        <Link href={ROUTES.USER_PROFILE(row.donor.id)} className="text-stone-700 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
          {row.donor.name}
        </Link>
      ),
    },
    {
      key: 'quantity',
      header: 'Remaining',
      render: (row: AdminListing) => (
        <span className="whitespace-nowrap tabular-nums text-stone-700">
          {formatNumber(row.remainingQuantity, locale, 2)} / {formatNumber(row.quantity, locale, 2)} {row.unitName}
          <span className="block text-xs text-stone-500">
            {row.openClaims} open · {row.completedClaims} collected
          </span>
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row: AdminListing) => <ListingStatusBadge status={row.status} />,
    },
    {
      key: 'dates',
      header: 'Posted / expires',
      render: (row: AdminListing) => (
        <span className="whitespace-nowrap text-xs text-stone-600">
          {formatLocalDateTime(row.createdAt, locale)}
          <span className="block">{formatLocalDateTime(row.expiresAt, locale)}</span>
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (row: AdminListing) => (
        <div className="flex justify-end gap-2">
          <Link
            href={ROUTES.LISTING_DETAIL(row.id)}
            className={buttonClassName({ variant: 'outline', size: 'sm' })}
            aria-label={`View ${row.title}`}
          >
            View
          </Link>
          {isEditable(row.status) && row.completedClaims === 0 && (
            <Link
              href={ROUTES.EDIT_LISTING(row.id)}
              className={buttonClassName({ variant: 'outline', size: 'sm' })}
              aria-label={`Edit ${row.title}`}
            >
              Edit
            </Link>
          )}
          {isEditable(row.status) && row.completedClaims === 0 && (
            <Button variant="destructive" size="sm" onClick={() => setRemoving(row)} aria-label={`Remove ${row.title}`}>
              Remove
            </Button>
          )}
        </div>
      ),
    },
  ];

  const resetPage = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Listings" subtitle="Every listing in any status and area. Edits and removals are recorded in the audit log." />
      <div className="flex flex-wrap gap-2">
        <TableSearch value={search} onChange={setSearch} placeholder="Search title or donor" />
        <FilterSelect label="Filter by status" value={status} options={statusFilters} onChange={resetPage((v: string) => setStatus(v as ListingStatus | ''))} />
        <FilterSelect
          label="Filter by area"
          value={areaId}
          options={[{ value: '', label: 'All areas' }, ...(referenceData?.areas ?? []).map((a) => ({ value: a.id, label: a.nameEn }))]}
          onChange={resetPage(setAreaId)}
        />
        <FilterSelect
          label="Filter by category"
          value={categoryId}
          options={[{ value: '', label: 'All categories' }, ...(referenceData?.categories ?? []).map((c) => ({ value: c.id, label: c.nameEn }))]}
          onChange={resetPage(setCategoryId)}
        />
      </div>
      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : isError ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load listings')} onRetry={() => void refetch()} />
      ) : (
        <>
          <p className="text-sm text-stone-500" aria-live="polite">
            {data?.meta.totalItems ?? 0} listing{data?.meta.totalItems === 1 ? '' : 's'}
          </p>
          <DataTable
            columns={columns}
            data={data?.items ?? []}
            rowKey={(row) => row.id}
            emptyTitle="No listings found"
            emptyDescription="Try another search or filter."
          />
          {data && data.meta.totalPages > 1 && (
            <TablePagination page={page} totalPages={data.meta.totalPages} onPageChange={setPage} />
          )}
        </>
      )}
      {removing && (
        <RemoveListingDialog listing={removing} open onOpenChange={(open) => !open && setRemoving(null)} />
      )}
    </div>
  );
}

'use client';

import { REFERENCE_DATA_TYPES, type ReferenceDataType } from '@shareplate/common';
import { Plus } from 'lucide-react';
import * as React from 'react';
import { DataTable, type DataTableColumn } from '@/lib/components/common/data-table.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { REFERENCE_TYPE_META } from '@/lib/constants/admin.constants';
import { useGetAdminReferenceData, useSaveReferenceItem } from '@/lib/services/admin/use-admin.service';
import type { AdminArea, AdminCategory, AdminReferenceItem, AdminUnit } from '@/lib/types/admin.types';
import { Badge } from '@/lib/ui/badge.ui';
import { Button } from '@/lib/ui/button.ui';
import { Tabs } from '@/lib/ui/tabs.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { ReferenceItemDialog } from './reference-item-dialog.component';

/** Columns specific to each list, between the names and the status. */
const EXTRA_COLUMNS: Record<ReferenceDataType, DataTableColumn<AdminReferenceItem>[]> = {
  categories: [
    { key: 'slug', header: 'Slug', render: (row) => <code className="text-xs">{(row as AdminCategory).slug}</code> },
    { key: 'order', header: 'Order', render: (row) => <span className="tabular-nums">{(row as AdminCategory).sortOrder}</span> },
  ],
  allergens: [{ key: 'slug', header: 'Slug', render: (row) => <code className="text-xs">{(row as AdminCategory).slug}</code> }],
  units: [
    { key: 'code', header: 'Code', render: (row) => <code className="text-xs">{(row as AdminUnit).code}</code> },
    { key: 'meals', header: 'Meals / unit', render: (row) => <span className="tabular-nums">{(row as AdminUnit).mealsPerUnit}</span> },
    { key: 'kg', header: 'kg / unit', render: (row) => <span className="tabular-nums">{(row as AdminUnit).kgPerUnit}</span> },
  ],
  areas: [
    { key: 'city', header: 'City', render: (row) => (row as AdminArea).city },
    {
      key: 'centre',
      header: 'Centre',
      render: (row) => (
        <span className="whitespace-nowrap text-xs tabular-nums text-slate-600">
          {(row as AdminArea).lat.toFixed(4)}, {(row as AdminArea).lng.toFixed(4)}
        </span>
      ),
    },
  ],
};

/**
 * `/admin/reference-data`: the lists donors and recipients choose from, managed without code
 * changes (FR-57, NFR-19). Items are deactivated rather than deleted.
 */
export function ReferenceDataManager() {
  const [type, setType] = React.useState<ReferenceDataType>('categories');
  const [editing, setEditing] = React.useState<AdminReferenceItem | 'new' | null>(null);
  const [toggleError, setToggleError] = React.useState<string | null>(null);
  const { data, isLoading, isError, error, refetch } = useGetAdminReferenceData();
  const save = useSaveReferenceItem();
  const meta = REFERENCE_TYPE_META[type];

  const toggleActive = async (row: AdminReferenceItem) => {
    setToggleError(null);
    try {
      await save.mutateAsync({ type, id: row.id, body: { isActive: !row.isActive } });
    } catch (err) {
      setToggleError(extractFormErrorMessage(err, 'Could not change the item'));
    }
  };

  const columns: DataTableColumn<AdminReferenceItem>[] = [
    {
      key: 'name',
      header: 'Name',
      render: (row) => (
        <div>
          <p className="font-medium text-slate-900">{row.nameEn}</p>
          <p lang="bn" className="text-xs text-slate-500">
            {row.nameBn}
          </p>
        </div>
      ),
    },
    ...EXTRA_COLUMNS[type],
    { key: 'usage', header: 'Listings', render: (row) => <span className="tabular-nums">{row.usageCount}</span> },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <Badge variant={row.isActive ? 'success' : 'neutral'}>{row.isActive ? 'Active' : 'Inactive'}</Badge>,
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setEditing(row)} aria-label={`Edit ${row.nameEn}`}>
            Edit
          </Button>
          <Button
            variant="ghost"
            size="sm"
            disabled={save.isPending}
            onClick={() => void toggleActive(row)}
            aria-label={`${row.isActive ? 'Deactivate' : 'Activate'} ${row.nameEn}`}
          >
            {row.isActive ? 'Deactivate' : 'Activate'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reference Data"
        subtitle="Food categories, allergen tags, units with meal conversion rates, and areas. Changes are live at once and recorded in the audit log."
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={type}
          onValueChange={(value) => setType(value as ReferenceDataType)}
          tabs={REFERENCE_DATA_TYPES.map((value) => ({ value, label: REFERENCE_TYPE_META[value].label }))}
          className="flex-wrap"
        />
        <Button onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" aria-hidden />
          Add {meta.singular}
        </Button>
      </div>
      <FormAlert variant="error" message={toggleError} />
      {isLoading ? (
        <LoadingSkeleton rows={6} />
      ) : isError || !data ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load reference data')} onRetry={() => void refetch()} />
      ) : (
        <div role="tabpanel" aria-label={meta.label}>
          <DataTable
            columns={columns}
            data={data[type] as AdminReferenceItem[]}
            rowKey={(row) => row.id}
            emptyTitle={`No ${meta.label.toLowerCase()} yet`}
          />
        </div>
      )}
      {editing && (
        <ReferenceItemDialog
          type={type}
          item={editing === 'new' ? undefined : editing}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}
    </div>
  );
}

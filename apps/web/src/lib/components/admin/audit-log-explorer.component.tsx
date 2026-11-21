'use client';

import { AUDIT_LOG_ACTIONS, AUDIT_TARGET_TYPES, type AuditTargetType } from '@shareplate/common';
import { ChevronDown, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FilterSelect } from '@/lib/components/common/filter-select.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TablePagination } from '@/lib/components/common/table-pagination.component';
import { AUDIT_ACTION_META, AUDIT_TARGET_LABELS, auditActionMeta } from '@/lib/constants/admin.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetAdminUsers, useGetAuditLogs } from '@/lib/services/admin/use-admin.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { AuditLogEntry } from '@/lib/types/admin.types';
import { Badge } from '@/lib/ui/badge.ui';
import { Button } from '@/lib/ui/button.ui';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/lib/ui/table.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { AuditDiff } from './audit-diff.component';

const PAGE_SIZE = 25;

/** Where an audit target opens in the console. */
function targetHref(entry: AuditLogEntry): string | null {
  switch (entry.targetType) {
    case 'user':
      return `${ROUTES.ADMIN.USERS}?userId=${entry.targetId}`;
    case 'organization':
      return ROUTES.ADMIN.VERIFICATION_DETAIL(entry.targetId);
    case 'listing':
      return ROUTES.LISTING_DETAIL(entry.targetId);
    case 'claim':
      return ROUTES.CLAIM_DETAIL(entry.targetId);
    case 'report':
      return ROUTES.ADMIN.REPORT_DETAIL(entry.targetId);
    case 'reference_data':
      return ROUTES.ADMIN.REFERENCE_DATA;
    default:
      return null;
  }
}

/** `/admin/audit-logs`: the immutable record of admin actions and verification decisions (FR-56). */
export function AuditLogExplorer() {
  const locale = useUiStore((s) => s.locale);
  const searchParams = useSearchParams();
  const [targetId, setTargetId] = React.useState(searchParams.get('targetId') ?? '');
  const [action, setAction] = React.useState('');
  const [targetType, setTargetType] = React.useState<AuditTargetType | ''>('');
  const [actorId, setActorId] = React.useState('');
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const [expanded, setExpanded] = React.useState<Set<string>>(new Set());
  const rangeInvalid = Boolean(from && to && from > to);

  const { data: admins } = useGetAdminUsers({ role: 'admin', page: 1, limit: 100 });
  const { data, isLoading, isError, error, refetch, isFetching } = useGetAuditLogs({
    actorId: actorId || undefined,
    action: action || undefined,
    targetType: targetType || undefined,
    targetId: targetId || undefined,
    from: rangeInvalid ? undefined : from || undefined,
    to: rangeInvalid ? undefined : to || undefined,
    page,
    limit: PAGE_SIZE,
  });

  const filtered = Boolean(action || targetType || actorId || from || to || targetId);
  const change = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setPage(1);
  };
  const toggle = (id: string) =>
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="space-y-6">
      <PageHeader
        title="Audit log"
        subtitle="Every administrator action and verification decision, kept unchanged for at least a year."
      />

      <section aria-label="Filters" className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-stone-700">Action</span>
          <FilterSelect
            label="Filter by action"
            value={action}
            options={[{ value: '', label: 'All actions' }, ...AUDIT_LOG_ACTIONS.map((value) => ({ value, label: AUDIT_ACTION_META[value].label }))]}
            onChange={change(setAction)}
          />
        </div>
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-stone-700">Target</span>
          <FilterSelect
            label="Filter by target type"
            value={targetType}
            options={[{ value: '', label: 'All targets' }, ...AUDIT_TARGET_TYPES.map((value) => ({ value, label: AUDIT_TARGET_LABELS[value] }))]}
            onChange={change((value: string) => setTargetType(value as AuditTargetType | ''))}
          />
        </div>
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-stone-700">Administrator</span>
          <FilterSelect
            label="Filter by administrator"
            value={actorId}
            options={[{ value: '', label: 'All administrators' }, ...(admins?.items ?? []).map((a) => ({ value: a.id, label: a.name }))]}
            onChange={change(setActorId)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="audit-from">From</Label>
          <Input id="audit-from" type="date" value={from} max={to || undefined} onChange={(e) => change(setFrom)(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="audit-to">To</Label>
          <Input id="audit-to" type="date" value={to} min={from || undefined} onChange={(e) => change(setTo)(e.target.value)} />
        </div>
        {filtered && (
          <Button
            variant="ghost"
            onClick={() => {
              setAction('');
              setTargetType('');
              setActorId('');
              setFrom('');
              setTo('');
              setTargetId('');
              setPage(1);
            }}
          >
            Clear filters
          </Button>
        )}
      </section>
      {rangeInvalid && (
        <p role="alert" className="text-sm text-red-700">
          The end date must be on or after the start date.
        </p>
      )}
      {targetId && (
        <p className="text-sm text-stone-600">
          Showing entries for one {targetType ? AUDIT_TARGET_LABELS[targetType].toLowerCase() : 'record'} only.
        </p>
      )}

      {isLoading ? (
        <LoadingSkeleton rows={8} />
      ) : isError || !data ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load the audit log')} onRetry={() => void refetch()} />
      ) : data.items.length === 0 ? (
        <EmptyState title="No audit entries" description={filtered ? 'Nothing matches these filters.' : 'Admin actions will appear here.'} />
      ) : (
        <div className={isFetching ? 'space-y-4 opacity-70 transition-opacity' : 'space-y-4'}>
          <p className="text-sm text-stone-500" aria-live="polite">
            {data.meta.totalItems} entr{data.meta.totalItems === 1 ? 'y' : 'ies'}
          </p>
          <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <Table aria-label="Audit log entries">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-8">
                    <span className="sr-only">Details</span>
                  </TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Administrator</TableHead>
                  <TableHead>Action</TableHead>
                  <TableHead>Target</TableHead>
                  <TableHead>Reason</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.items.map((entry) => {
                  const meta = auditActionMeta(entry.action);
                  const open = expanded.has(entry.id);
                  const href = targetHref(entry);
                  const label = entry.targetLabel ?? `${entry.targetId.slice(0, 8)}…`;
                  return (
                    <React.Fragment key={entry.id}>
                      <TableRow>
                        <TableCell>
                          <button
                            type="button"
                            onClick={() => toggle(entry.id)}
                            aria-expanded={open}
                            aria-controls={`audit-details-${entry.id}`}
                            aria-label={`${open ? 'Hide' : 'Show'} details for ${meta.label}`}
                            className="rounded p-1 text-stone-500 hover:bg-stone-100"
                          >
                            {open ? <ChevronDown className="h-4 w-4" aria-hidden /> : <ChevronRight className="h-4 w-4" aria-hidden />}
                          </button>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-stone-600">{formatLocalDateTime(entry.createdAt, locale)}</TableCell>
                        <TableCell className="text-stone-700">{entry.actor.name}</TableCell>
                        <TableCell>
                          <Badge variant={meta.variant} className="whitespace-nowrap">
                            {meta.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="block text-xs text-stone-500">
                            {AUDIT_TARGET_LABELS[entry.targetType]}
                            {entry.metadata.type ? ` · ${entry.metadata.type}` : ''}
                          </span>
                          {href ? (
                            <Link href={href} className="text-stone-900 hover:text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
                              {label}
                            </Link>
                          ) : (
                            <span className="text-stone-900">{label}</span>
                          )}
                        </TableCell>
                        <TableCell className="max-w-xs text-stone-700">
                          <span className="line-clamp-2">{entry.reason ?? '—'}</span>
                        </TableCell>
                      </TableRow>
                      {open && (
                        <TableRow id={`audit-details-${entry.id}`} className="bg-stone-50/60">
                          <TableCell />
                          <TableCell colSpan={5}>
                            <AuditDiff metadata={entry.metadata} />
                            {entry.ipAddress && <p className="mt-2 text-xs text-stone-400">IP address {entry.ipAddress}</p>}
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {data.meta.totalPages > 1 && <TablePagination page={page} totalPages={data.meta.totalPages} onPageChange={setPage} />}
        </div>
      )}
    </div>
  );
}

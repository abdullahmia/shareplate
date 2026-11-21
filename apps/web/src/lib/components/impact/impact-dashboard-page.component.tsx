'use client';

import { Leaf } from 'lucide-react';
import * as React from 'react';
import { EmptyState } from '@/lib/components/common/empty-state.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { TablePagination } from '@/lib/components/common/table-pagination.component';
import { useGetMyImpact } from '@/lib/services/impact/use-impact.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button } from '@/lib/ui/button.ui';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { formatNumber } from '@/lib/utils/number.utils';
import { DonationSummaryDownload } from './donation-summary-download.component';
import { ImpactHistoryTable } from './impact-history-table.component';
import { MonthlyImpactChart } from './monthly-impact-chart.component';

const PAGE_SIZE = 10;

function KpiCard({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 sm:p-5">
      <p className="text-sm text-stone-600">{label}</p>
      <p className="mt-1 text-2xl font-medium tabular-nums text-stone-900 sm:text-3xl">
        {value}
        {unit ? <span className="ml-1 text-base font-medium text-stone-500">{unit}</span> : null}
      </p>
    </div>
  );
}

/**
 * `/impact`: the Donor's or Recipient's own impact (FR-49): totals, meals per month and the
 * handover history for a chosen period, plus the donation summary PDF for Donors (FR-51).
 */
export function ImpactDashboardPage() {
  const user = useSessionStore((s) => s.user);
  const locale = useUiStore((s) => s.locale);
  const [from, setFrom] = React.useState('');
  const [to, setTo] = React.useState('');
  const [page, setPage] = React.useState(1);
  const isParty = user?.role === 'donor' || user?.role === 'recipient';
  const rangeInvalid = Boolean(from && to && from > to);

  const { data, isLoading, isError, error, refetch, isFetching } = useGetMyImpact(
    { from: from || undefined, to: to || undefined, page, limit: PAGE_SIZE },
    isParty && !rangeInvalid,
  );

  if (user && !isParty) {
    return (
      <div className="space-y-6">
        <PageHeader title="Impact & handover history" />
        <EmptyState
          icon={Leaf}
          title="Impact history is for Donors and Recipients"
          description="Platform-wide totals are on the home page."
        />
      </div>
    );
  }

  const isDonor = user?.role === 'donor';
  const verb = isDonor ? 'shared' : 'received';
  const filtered = Boolean(from || to);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Impact & handover history"
        subtitle={
          isDonor
            ? 'The meals and food your donations provided, from every confirmed handover.'
            : 'The meals and food your organization received, from every confirmed handover.'
        }
      />

      <section aria-label="Period" className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="impact-from">From</Label>
          <Input
            id="impact-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="impact-to">To</Label>
          <Input
            id="impact-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
          />
        </div>
        {filtered && (
          <Button
            variant="ghost"
            onClick={() => {
              setFrom('');
              setTo('');
              setPage(1);
            }}
          >
            Show all time
          </Button>
        )}
        <p className="text-sm text-stone-500 sm:ml-auto" aria-live="polite">
          {rangeInvalid ? (
            <span role="alert" className="text-red-700">
              The end date must be on or after the start date.
            </span>
          ) : filtered ? (
            'Showing the chosen period (Dhaka time).'
          ) : (
            'Showing all time.'
          )}
        </p>
      </section>

      {isLoading || !user ? (
        <LoadingSkeleton rows={4} />
      ) : isError || !data ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load your impact')} onRetry={() => void refetch()} />
      ) : (
        <div className={isFetching ? 'space-y-6 opacity-70 transition-opacity' : 'space-y-6'}>
          <section aria-label="Impact totals" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KpiCard label={`Meals ${verb}`} value={formatNumber(data.totalMeals, locale)} />
            <KpiCard label="Food weight" value={formatNumber(data.totalKg, locale, 1)} unit="kg" />
            <KpiCard label="Completed handovers" value={formatNumber(data.totalHandovers, locale)} />
          </section>

          <MonthlyImpactChart data={data.monthly} locale={locale} verb={verb} />

          {isDonor && <DonationSummaryDownload />}

          <section aria-labelledby="impact-history-title" className="rounded-xl border border-stone-200 bg-white p-4 sm:p-6">
            <h2 id="impact-history-title" className="mb-3 text-base font-medium text-stone-900">
              Completed handovers
            </h2>
            {data.history.items.length === 0 ? (
              <EmptyState
                icon={Leaf}
                title={filtered ? 'No handovers in this period' : 'No completed handovers yet'}
                description={
                  isDonor
                    ? 'When a Recipient collects your food and you confirm the handover code, it appears here.'
                    : 'When you collect food and the Donor confirms your handover code, it appears here.'
                }
              />
            ) : (
              <>
                <ImpactHistoryTable items={data.history.items} role={data.role} locale={locale} />
                {data.history.meta.totalPages > 1 && (
                  <TablePagination page={page} totalPages={data.history.meta.totalPages} onPageChange={setPage} />
                )}
              </>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

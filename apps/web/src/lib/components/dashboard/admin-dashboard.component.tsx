'use client';

import { AlertTriangle, CheckCircle2, ChevronRight, Flag, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { ColumnChart, type ColumnChartPoint } from '@/lib/components/common/column-chart.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FilterSelect } from '@/lib/components/common/filter-select.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useGetAdminAnalytics } from '@/lib/services/admin/use-admin.service';
import { useGetReferenceData } from '@/lib/services/reference-data/use-get-reference-data.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { AdminAnalytics } from '@/lib/types/admin.types';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';
import { Tabs } from '@/lib/ui/tabs.ui';
import { cn } from '@/lib/utils/cn.utils';
import { dhakaToday, formatCalendarDate, shiftCalendarDate } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { formatCompactNumber, formatNumber } from '@/lib/utils/number.utils';

type Preset = '7d' | '30d' | 'custom';
type Metric = 'listings' | 'claims' | 'completedHandovers' | 'meals';

const PRESETS = [
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'custom', label: 'Custom' },
];

const METRICS: { value: Metric; label: string; unit: (n: number) => string }[] = [
  { value: 'listings', label: 'Listings', unit: (n) => (n === 1 ? 'listing' : 'listings') },
  { value: 'claims', label: 'Claims', unit: (n) => (n === 1 ? 'claim' : 'claims') },
  { value: 'completedHandovers', label: 'Handovers', unit: (n) => (n === 1 ? 'handover' : 'handovers') },
  { value: 'meals', label: 'Meals', unit: () => 'meals' },
];

function KpiCard({
  label,
  value,
  unit,
  detail,
  children,
}: {
  label: string;
  value: string;
  unit?: string;
  detail?: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5">
      <p className="text-sm text-slate-600">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 sm:text-3xl">
        {value}
        {unit ? <span className="ml-1 text-base font-medium text-slate-500">{unit}</span> : null}
      </p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
      {children}
    </div>
  );
}

function QueueLink({
  href,
  icon,
  label,
  count,
  detail,
}: {
  href: string;
  icon: React.ReactNode;
  label: string;
  count: number;
  detail: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-4 rounded-xl border border-slate-200 bg-white p-4 hover:border-emerald-300 hover:bg-emerald-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-slate-900">{label}</span>
        <span className="block text-xs text-slate-500">{detail}</span>
      </span>
      <span className="text-2xl font-semibold tabular-nums text-slate-900">{count}</span>
      <ChevronRight className="h-4 w-4 text-slate-400 group-hover:text-emerald-700" aria-hidden />
    </Link>
  );
}

/** Time-to-claim against the 30-minute target (SRS Sec 1.3), told by icon and words, not colour alone. */
function TargetStatus({ data }: { data: AdminAnalytics }) {
  if (data.avgTimeToClaimMinutes === null) {
    return <p className="mt-2 text-xs text-slate-500">No claims on listings from this period yet.</p>;
  }
  const met = data.avgTimeToClaimMinutes <= data.timeToClaimTargetMinutes;
  const Icon = met ? CheckCircle2 : AlertTriangle;
  return (
    <p
      className={cn(
        'mt-2 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium',
        met ? 'bg-green-50 text-green-800' : 'bg-amber-50 text-amber-800',
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {met ? 'Within' : 'Above'} the {data.timeToClaimTargetMinutes}-minute target
    </p>
  );
}

/**
 * The admin home (UI-2, FR-55): platform health for a period and area, the queues waiting
 * for action, and activity over time.
 */
export function AdminDashboard() {
  const dictionary = useUiStore((s) => s.dictionary);
  const locale = useUiStore((s) => s.locale);
  const today = dhakaToday();
  const [preset, setPreset] = React.useState<Preset>('30d');
  const [customFrom, setCustomFrom] = React.useState(shiftCalendarDate(today, -29));
  const [customTo, setCustomTo] = React.useState(today);
  const [areaId, setAreaId] = React.useState('');
  const [metric, setMetric] = React.useState<Metric>('listings');
  const { data: referenceData } = useGetReferenceData();

  const from = preset === '7d' ? shiftCalendarDate(today, -6) : preset === '30d' ? shiftCalendarDate(today, -29) : customFrom;
  const to = preset === 'custom' ? customTo : today;
  const rangeInvalid = preset === 'custom' && (!customFrom || !customTo || customFrom > customTo);

  const { data, isLoading, isError, error, refetch, isFetching } = useGetAdminAnalytics(
    { from, to, areaId: areaId || undefined },
    !rangeInvalid,
  );

  const areaOptions = [
    { value: '', label: 'All areas' },
    ...(referenceData?.areas ?? []).map((area) => ({ value: area.id, label: area.nameEn })),
  ];

  return (
    <div className="space-y-6">
      <PageHeader title={dictionary.dashboard.adminTitle} subtitle={dictionary.dashboard.adminSubtitle} />

      <section aria-label="Filters" className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-slate-700">Period</span>
          <Tabs value={preset} onValueChange={(value) => setPreset(value as Preset)} tabs={PRESETS} />
        </div>
        {preset === 'custom' && (
          <div className="flex gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="analytics-from">From</Label>
              <Input id="analytics-from" type="date" value={customFrom} max={customTo || today} onChange={(e) => setCustomFrom(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="analytics-to">To</Label>
              <Input id="analytics-to" type="date" value={customTo} min={customFrom} max={today} onChange={(e) => setCustomTo(e.target.value)} />
            </div>
          </div>
        )}
        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-slate-700">Area</span>
          <FilterSelect label="Filter by area" value={areaId} options={areaOptions} onChange={setAreaId} />
        </div>
        <p className="text-sm text-slate-500 lg:ml-auto" aria-live="polite">
          {rangeInvalid ? (
            <span role="alert" className="text-red-700">
              Choose a start date on or before the end date.
            </span>
          ) : (
            `${formatCalendarDate(from, locale)} – ${formatCalendarDate(to, locale)}, Dhaka time`
          )}
        </p>
      </section>

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : isError || !data ? (
        <ErrorState message={extractFormErrorMessage(error, 'Could not load analytics')} onRetry={() => void refetch()} />
      ) : (
        <div className={cn('space-y-6', isFetching && 'opacity-70 transition-opacity')}>
          <section aria-label="Waiting for action" className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <QueueLink
              href={ROUTES.ADMIN.VERIFICATIONS}
              icon={<ShieldCheck className="h-5 w-5" aria-hidden />}
              label="Pending organization verifications"
              count={data.queues.pendingVerifications}
              detail="Organizations waiting for a decision"
            />
            <QueueLink
              href={ROUTES.ADMIN.REPORTS}
              icon={<Flag className="h-5 w-5" aria-hidden />}
              label="Open issue reports"
              count={data.queues.openReports}
              detail={
                data.queues.priorityReports > 0
                  ? `${data.queues.priorityReports} food safety report${data.queues.priorityReports === 1 ? '' : 's'} first`
                  : 'No food safety reports waiting'
              }
            />
          </section>

          <section aria-label="Platform health" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <KpiCard
              label="Total listings"
              value={formatNumber(data.totalListings, locale)}
              detail={`${formatNumber(data.expiredListings, locale)} expired before pickup`}
            />
            <KpiCard
              label="Claims submitted"
              value={formatNumber(data.totalClaims, locale)}
              detail={`${formatNumber(data.completedHandovers, locale)} handovers completed`}
            />
            <KpiCard
              label="Completion rate"
              value={formatNumber(data.completionRatePct, locale, 1)}
              unit="%"
              detail="Listings from this period with a completed handover"
            />
            <KpiCard
              label="Avg. time-to-claim"
              value={data.avgTimeToClaimMinutes === null ? '–' : formatNumber(data.avgTimeToClaimMinutes, locale, 1)}
              unit={data.avgTimeToClaimMinutes === null ? undefined : 'min'}
              detail={
                data.listingsClaimed > 0
                  ? `${formatNumber(data.claimedWithinTargetPct, locale, 1)}% of ${formatNumber(data.listingsClaimed, locale)} claimed listings within target`
                  : undefined
              }
            >
              <TargetStatus data={data} />
            </KpiCard>
            <KpiCard
              label="Active users"
              value={formatNumber(data.activeUsers, locale)}
              detail={`${formatNumber(data.activeDonors, locale)} donors posted · ${formatNumber(data.activeRecipients, locale)} recipients claimed`}
            />
            <KpiCard
              label="Meals shared"
              value={formatNumber(data.totalMealsShared, locale)}
              detail={`${formatNumber(data.totalKgSaved, locale, 1)} kg of food`}
            />
          </section>

          <ActivityChart data={data} metric={metric} onMetricChange={setMetric} />
        </div>
      )}
    </div>
  );
}

function ActivityChart({
  data,
  metric,
  onMetricChange,
}: {
  data: AdminAnalytics;
  metric: Metric;
  onMetricChange: (metric: Metric) => void;
}) {
  const locale = useUiStore((s) => s.locale);
  const meta = METRICS.find((m) => m.value === metric)!;
  const weekly = data.range.bucket === 'week';
  // About six date labels, so they stay apart even at phone width
  const labelEvery = data.series.length > 7 ? Math.ceil(data.series.length / 6) : 1;

  const points: ColumnChartPoint[] = data.series.map((point, index) => {
    const value = point[metric];
    const date = formatCalendarDate(point.period, locale);
    const title = weekly ? `Week of ${date}` : date;
    const valueText = `${formatNumber(value, locale, 2)} ${meta.unit(value)}`;
    return {
      key: point.period,
      value,
      axisLabel:
        index % labelEvery === 0
          ? new Intl.DateTimeFormat(locale === 'bn' ? 'bn-BD' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
              new Date(`${point.period}T00:00:00Z`),
            )
          : '',
      ariaLabel: `${title}: ${valueText}`,
      tooltipTitle: title,
      tooltipValue: valueText,
      tableCells: [
        title,
        formatNumber(point.listings, locale),
        formatNumber(point.claims, locale),
        formatNumber(point.completedHandovers, locale),
        formatNumber(point.meals, locale, 2),
      ],
    };
  });

  return (
    <ColumnChart
      title={`${meta.label} per ${weekly ? 'week' : 'day'}`}
      titleId="admin-activity-title"
      points={points}
      tableHeaders={[weekly ? 'Week' : 'Day', 'Listings', 'Claims', 'Handovers', 'Meals']}
      formatAxis={(value) => formatCompactNumber(value, locale)}
      emptyMessage="No activity in this period."
      actions={<Tabs value={metric} onValueChange={(value) => onMetricChange(value as Metric)} tabs={METRICS} />}
    />
  );
}

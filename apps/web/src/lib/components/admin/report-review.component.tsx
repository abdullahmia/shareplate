'use client';

import { RESOLUTION_ACTIONS, type ResolutionAction } from '@shareplate/common';
import { AlertTriangle, ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import * as React from 'react';
import { DetailList } from '@/lib/components/common/detail-list.component';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import {
  REPORT_CATEGORY_LABELS,
  REPORT_STATUS_META,
  RESOLUTION_ACTION_LABELS,
} from '@/lib/constants/reports.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import {
  useGetAdminReport,
  useResolveReport,
  useStartReportReview,
} from '@/lib/services/reports/use-reports.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { AdminReportDetail } from '@/lib/types/reports.types';
import { Badge } from '@/lib/ui/badge.ui';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

type Decision = 'dismiss' | Exclude<ResolutionAction, 'none'> | 'resolve_no_action';

const DECISIONS: { value: Decision; label: string; description: string }[] = [
  { value: 'dismiss', label: 'Dismiss', description: 'The report does not need action.' },
  { value: 'resolve_no_action', label: 'Resolve without action', description: 'Handled, but no sanction is needed.' },
  ...RESOLUTION_ACTIONS.filter((a): a is Exclude<ResolutionAction, 'none'> => a !== 'none').map((value) => ({
    value,
    label: RESOLUTION_ACTION_LABELS[value],
    description: {
      warning: 'Notify the user with an official warning.',
      listing_removed: 'Cancel the listing and its open claims.',
      user_suspended: 'Block the account now and stop its open listings and claims.',
      user_banned: 'Permanently block the account and stop its open listings and claims.',
    }[value],
  })),
];

function available(decision: Decision, report: AdminReportDetail) {
  if (decision === 'listing_removed') return !!report.listing;
  if (decision === 'warning' || decision === 'user_suspended' || decision === 'user_banned') {
    return !!report.targetUser && report.targetUser.role !== 'admin';
  }
  return true;
}

/** Resolution form with mandatory notes and a confirmation step (FR-46, UI-6). */
function ResolutionForm({ report }: { report: AdminReportDetail }) {
  const resolve = useResolveReport();
  const [decision, setDecision] = React.useState<Decision | null>(null);
  const [notes, setNotes] = React.useState('');
  const [confirming, setConfirming] = React.useState(false);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const label = DECISIONS.find((d) => d.value === decision)?.label;

  const review = (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    if (!decision) return setErrorMsg('Choose an outcome');
    if (notes.trim().length < 5) return setErrorMsg('Outcome notes are required (at least 5 characters)');
    setConfirming(true);
  };

  const confirm = async () => {
    if (!decision) return;
    try {
      await resolve.mutateAsync({
        id: report.id,
        body: {
          status: decision === 'dismiss' ? 'dismissed' : 'resolved',
          resolutionAction: decision === 'dismiss' || decision === 'resolve_no_action' ? 'none' : decision,
          outcomeNotes: notes.trim(),
        },
      });
      setConfirming(false);
    } catch (err) {
      setConfirming(false);
      setErrorMsg(extractFormErrorMessage(err, 'Could not resolve this report'));
    }
  };

  return (
    <section aria-labelledby="resolution-title" className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
      <h2 id="resolution-title" className="text-base font-medium text-stone-900">
        Outcome
      </h2>
      <form method="post" onSubmit={review} noValidate aria-label="Resolve report" className="space-y-4">
        <fieldset className="space-y-2">
          <legend className="sr-only">Outcome</legend>
          {DECISIONS.filter((d) => available(d.value, report)).map((option) => (
            <label key={option.value} className="flex cursor-pointer items-start gap-3 rounded-lg border border-stone-200 p-3 hover:bg-stone-50">
              <input
                type="radio"
                name="decision"
                value={option.value}
                checked={decision === option.value}
                onChange={() => setDecision(option.value)}
                className="mt-1 accent-emerald-600"
              />
              <span>
                <span className="block text-sm font-medium text-stone-900">{option.label}</span>
                <span className="block text-xs text-stone-600">{option.description}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <FormTextareaField
          id="outcome-notes"
          label="Outcome notes (required, kept in the audit log)"
          rows={3}
          maxLength={1000}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
        <FormAlert variant="error" message={errorMsg} />
        <div className="flex justify-end">
          <Button type="submit">Review decision</Button>
        </div>
      </form>
      <Dialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`${label}?`}
        description={
          decision === 'user_suspended' || decision === 'user_banned'
            ? `${report.targetUser?.name} will be signed out and blocked immediately, and their open listings and claims cancelled.`
            : decision === 'listing_removed'
              ? `"${report.listing?.title}" will be cancelled with its open claims.`
              : 'The reporter will be notified of the outcome.'
        }
      >
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setConfirming(false)}>
            Go back
          </Button>
          <Button
            variant={decision === 'dismiss' || decision === 'resolve_no_action' ? 'default' : 'destructive'}
            disabled={resolve.isPending}
            onClick={() => void confirm()}
          >
            {resolve.isPending ? 'Saving...' : `Confirm: ${label}`}
          </Button>
        </div>
      </Dialog>
    </section>
  );
}

/**
 * `/admin/reports/[id]`: reporter, target context, photo evidence through signed links and
 * the resolution form (FR-46).
 */
export function ReportReview({ reportId }: { reportId: string }) {
  const locale = useUiStore((s) => s.locale);
  const { data: report, isLoading, isError, error, refetch } = useGetAdminReport(reportId);
  const startReview = useStartReportReview();

  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (isError || !report) {
    return <ErrorState message={extractFormErrorMessage(error, 'Could not load this report')} onRetry={() => void refetch()} />;
  }

  const meta = REPORT_STATUS_META[report.status];
  const closed = report.status === 'resolved' || report.status === 'dismissed';
  const date = (value: string) => formatLocalDateTime(value, locale);

  return (
    <div className="space-y-6">
      <Link
        href={ROUTES.ADMIN.REPORTS}
        className="inline-flex items-center gap-1.5 rounded-sm text-sm text-stone-600 transition-colors duration-150 ease-calm hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
      >
        <ArrowLeft aria-hidden="true" strokeWidth={1.5} className="h-4 w-4" />
        Back to reports
      </Link>
      <PageHeader
        title={REPORT_CATEGORY_LABELS[report.category]}
        subtitle={`Received ${date(report.createdAt)}`}
        actions={
          <div className="flex items-center gap-2">
            {report.priority && (
              <Badge variant="danger">
                <AlertTriangle className="mr-1 h-3 w-3" aria-hidden="true" />
                Priority
              </Badge>
            )}
            <Badge variant={meta.variant}>{meta.label}</Badge>
          </div>
        }
      />

      {report.status === 'open' && (
        <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white p-4">
          <p className="flex-1 text-sm text-stone-700">Claim this report so other admins know you are on it.</p>
          <Button variant="outline" disabled={startReview.isPending} onClick={() => startReview.mutate(report.id)}>
            Start review
          </Button>
        </div>
      )}

      <section aria-labelledby="report-details" className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
        <h2 id="report-details" className="text-base font-medium text-stone-900">
          What was reported
        </h2>
        <p className="whitespace-pre-wrap text-sm text-stone-800">{report.description}</p>
        <DetailList
          items={[
            { label: 'Reported by', value: `${report.reporter.name} (${report.reporter.role})${report.reporter.email ? ` · ${report.reporter.email}` : ''}` },
            {
              label: 'Against',
              value: report.targetUser ? (
                <span>
                  {report.targetUser.name} ({report.targetUser.role}) · <span className="font-medium">{report.targetUser.status}</span>
                  <span className="block text-xs font-normal text-stone-500">
                    {[report.targetUser.email, report.targetUser.phone].filter(Boolean).join(' · ')}
                    {report.targetUser.priorReports > 0 ? ` · ${report.targetUser.priorReports} other report(s)` : ''}
                  </span>
                </span>
              ) : (
                '—'
              ),
            },
            ...(report.listing
              ? [
                  {
                    label: 'Listing',
                    value: (
                      <Link href={ROUTES.LISTING_DETAIL(report.listing.id)} className="text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
                        {report.listing.title} ({report.listing.status})
                      </Link>
                    ),
                  },
                ]
              : []),
            ...(report.claim ? [{ label: 'Claim', value: `Status: ${report.claim.status}` }] : []),
            ...(report.reviewedBy ? [{ label: 'Reviewer', value: report.reviewedBy.name ?? '—' }] : []),
          ]}
        />
      </section>

      <section aria-labelledby="evidence-title" className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
        <h2 id="evidence-title" className="text-base font-medium text-stone-900">
          Photo evidence ({report.evidence.length})
        </h2>
        {report.evidence.length === 0 ? (
          <p className="text-sm text-stone-500">No photos attached.</p>
        ) : (
          <ul aria-label="Evidence photos" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {report.evidence.map((photo, index) => (
              <li key={photo.path} className="aspect-square overflow-hidden rounded-lg border bg-stone-50">
                {photo.url ? (
                  <a href={photo.url} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL */}
                    <img src={photo.url} alt={`Evidence photo ${index + 1}`} className="h-full w-full object-cover" />
                  </a>
                ) : (
                  <span className="flex h-full items-center justify-center text-xs text-stone-500">Unavailable</span>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-stone-500">Links expire after 10 minutes; reload the page for fresh ones.</p>
      </section>

      {closed ? (
        <section aria-label="Outcome" className="space-y-2 rounded-xl border border-stone-200 bg-white p-5 text-sm">
          <p className="font-medium text-stone-900">
            {report.status === 'dismissed' ? 'Dismissed' : `Resolved: ${RESOLUTION_ACTION_LABELS[report.resolutionAction ?? 'none']}`}
          </p>
          {report.outcomeNotes && <p className="text-stone-700">{report.outcomeNotes}</p>}
          {report.reviewedAt && (
            <p className="text-xs text-stone-500">
              By {report.reviewedBy?.name ?? 'an admin'} on {date(report.reviewedAt)}
            </p>
          )}
        </section>
      ) : (
        <ResolutionForm report={report} />
      )}
    </div>
  );
}

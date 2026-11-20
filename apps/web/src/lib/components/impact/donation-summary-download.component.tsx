'use client';

import { IMPACT_TIMEZONE } from '@shareplate/common';
import { impactReceiptQuerySchema } from '@shareplate/validations';
import { Download } from 'lucide-react';
import * as React from 'react';
import { useDownloadDonationSummary } from '@/lib/services/impact/use-impact.service';
import { Button } from '@/lib/ui/button.ui';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

/** Today's calendar date in Dhaka as `YYYY-MM-DD`. */
export function dhakaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: IMPACT_TIMEZONE }).format(now);
}

/**
 * Date-range picker and download button for the Donor's donation summary PDF (FR-51).
 * Defaults to this year so far.
 */
export function DonationSummaryDownload() {
  const today = dhakaToday();
  const [from, setFrom] = React.useState(`${today.slice(0, 4)}-01-01`);
  const [to, setTo] = React.useState(today);
  const [error, setError] = React.useState<string | null>(null);
  const download = useDownloadDonationSummary();

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = impactReceiptQuerySchema.safeParse({ from, to });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Choose a valid period');
      return;
    }
    setError(null);
    download.mutate(parsed.data);
  };

  const message =
    error ?? (download.isError ? extractFormErrorMessage(download.error, 'Could not create the PDF. Try again.') : null);

  return (
    <section aria-labelledby="donation-summary-title" className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <h2 id="donation-summary-title" className="text-base font-semibold text-slate-900">
        Donation summary (PDF)
      </h2>
      <p className="mt-1 text-sm text-slate-600">
        Every confirmed handover in the period with the Recipient organization, its registration number, quantity
        and estimated meals. Up to one year per summary.
      </p>
      <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <Label htmlFor="summary-from">Summary from</Label>
          <Input id="summary-from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="summary-to">Summary to</Label>
          <Input id="summary-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        <Button type="submit" disabled={download.isPending}>
          <Download className="h-4 w-4" aria-hidden />
          {download.isPending ? 'Preparing PDF…' : 'Download PDF Summary'}
        </Button>
      </form>
      <div aria-live="polite" className="mt-2 min-h-5 text-sm">
        {message ? (
          <p role="alert" className="text-red-700">
            {message}
          </p>
        ) : download.isSuccess ? (
          <p className="text-emerald-700">Your donation summary has been downloaded.</p>
        ) : null}
      </div>
    </section>
  );
}

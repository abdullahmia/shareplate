'use client';

import type { NotificationEventType } from '@shareplate/common';
import * as React from 'react';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { PageHeader } from '@/lib/components/common/page-header.component';
import { NOTIFICATION_EVENT_LABELS } from '@/lib/constants/notifications.constants';
import {
  useGetNotificationPreferences,
  useUpdateNotificationPreferences,
} from '@/lib/services/notifications/use-notifications.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { NotificationPreference } from '@/lib/types/notifications.types';
import { Button } from '@/lib/ui/button.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

type Channel = 'email' | 'sms';

/**
 * `/settings/notifications`: which channels each event uses (FR-42). In-app is always on so
 * no status change is missed (FR-37); SMS is offered only for time-critical events (FR-39).
 */
export function NotificationPreferencesPage() {
  const locale = useUiStore((s) => s.locale);
  const { data, isLoading, isError, error, refetch } = useGetNotificationPreferences();
  const update = useUpdateNotificationPreferences();
  const [draft, setDraft] = React.useState<NotificationPreference[] | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);

  React.useEffect(() => {
    if (data && !draft) setDraft(data);
  }, [data, draft]);

  if (isLoading || (data && !draft)) return <LoadingSkeleton rows={6} />;
  if (isError || !data || !draft) {
    return <ErrorState message={extractFormErrorMessage(error, 'Could not load your settings')} onRetry={() => void refetch()} />;
  }

  const dirty = draft.some((row, i) => row.email !== data[i]?.email || row.sms !== data[i]?.sms);

  const toggle = (eventType: NotificationEventType, channel: Channel) => {
    setSaved(false);
    setDraft((rows) => rows!.map((row) => (row.eventType === eventType ? { ...row, [channel]: !row[channel] } : row)));
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setErrorMsg(null);
    try {
      const next = await update.mutateAsync({
        preferences: draft.map(({ eventType, email, sms, webPush }) => ({ eventType, inApp: true, email, sms, webPush })),
      });
      setDraft(next);
      setSaved(true);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not save your settings'));
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notification Settings"
        subtitle="Choose how you hear about each event. In-app notifications are always on."
      />
      <form method="post" onSubmit={(e) => void save(e)} aria-label="Notification settings" className="space-y-4">
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="sr-only">Notification channels per event</caption>
            <thead className="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th scope="col" className="px-4 py-3">Event</th>
                <th scope="col" className="px-4 py-3 text-center">In-app</th>
                <th scope="col" className="px-4 py-3 text-center">Email</th>
                <th scope="col" className="px-4 py-3 text-center">SMS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {draft.map((row) => {
                const label = NOTIFICATION_EVENT_LABELS[row.eventType];
                const name = locale === 'bn' ? label.bn : label.en;
                return (
                  <tr key={row.eventType}>
                    <th scope="row" className="px-4 py-3 text-left font-normal">
                      <span className="block font-medium text-slate-900">{name}</span>
                      <span className="block text-xs text-slate-500">{label.description}</span>
                    </th>
                    <td className="px-4 py-3 text-center">
                      <input type="checkbox" checked disabled aria-label={`${name}: in-app (always on)`} className="h-4 w-4" />
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={row.email}
                        onChange={() => toggle(row.eventType, 'email')}
                        aria-label={`${name}: email`}
                        className="h-4 w-4 accent-emerald-600"
                      />
                    </td>
                    <td className="px-4 py-3 text-center">
                      {row.smsAvailable ? (
                        <input
                          type="checkbox"
                          checked={row.sms}
                          onChange={() => toggle(row.eventType, 'sms')}
                          aria-label={`${name}: SMS`}
                          className="h-4 w-4 accent-emerald-600"
                        />
                      ) : (
                        <span className="text-xs text-slate-400" title="SMS is only sent for time-critical events">
                          <span aria-hidden="true">—</span>
                          <span className="sr-only">{name}: SMS not available</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-slate-500">
          SMS is only sent for time-critical events: an accepted claim and the 1-hour pickup reminder. Emails go to the
          address on your account and SMS to your phone number.
        </p>
        <FormAlert variant="error" message={errorMsg} />
        <FormAlert variant="success" message={saved && !dirty ? 'Notification settings saved.' : null} />
        <div className="flex justify-end">
          <Button type="submit" disabled={!dirty || update.isPending}>
            {update.isPending ? 'Saving...' : 'Save Settings'}
          </Button>
        </div>
      </form>
    </div>
  );
}

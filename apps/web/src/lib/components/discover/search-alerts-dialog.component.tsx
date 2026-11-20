'use client';

import type { CreateSearchAlertInput } from '@shareplate/validations';
import { Trash2 } from 'lucide-react';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import {
  useCreateSearchAlert,
  useDeleteSearchAlert,
  useGetSearchAlerts,
} from '@/lib/services/search-alerts/use-search-alerts.service';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export interface SearchAlertsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The current search, saved as the new alert. */
  criteria: Omit<CreateSearchAlertInput, 'name'>;
  criteriaSummary: string;
}

/** Save the current search as an alert and manage existing ones (FR-28). */
export function SearchAlertsDialog({ open, onOpenChange, criteria, criteriaSummary }: SearchAlertsDialogProps) {
  const alerts = useGetSearchAlerts({ enabled: open });
  const create = useCreateSearchAlert();
  const remove = useDeleteSearchAlert();
  const [name, setName] = React.useState('');
  const [message, setMessage] = React.useState<{ variant: 'error' | 'success'; text: string } | null>(null);

  const save = async () => {
    setMessage(null);
    try {
      await create.mutateAsync({ ...criteria, name: name.trim() });
      setName('');
      setMessage({ variant: 'success', text: 'Alert saved. We will notify you when matching food is posted.' });
    } catch (err) {
      setMessage({ variant: 'error', text: extractFormErrorMessage(err, 'Could not save the alert') });
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Search alerts"
      description="Get notified when new food matching your search is posted."
    >
      <div className="space-y-4">
        <div className="space-y-2 rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-600">Current search: {criteriaSummary}</p>
          <FormTextField
            id="search-alert-name"
            label="Alert name"
            placeholder="e.g. Halal meals near our shelter"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
          <Button size="sm" disabled={name.trim().length < 2 || create.isPending} onClick={() => void save()}>
            {create.isPending ? 'Saving...' : 'Save Alert'}
          </Button>
        </div>
        <FormAlert variant={message?.variant} message={message?.text} />
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-900">Your alerts</h3>
          {alerts.data && alerts.data.length > 0 ? (
            <ul aria-label="Saved search alerts" className="divide-y divide-slate-200 rounded-lg border border-slate-200">
              {alerts.data.map((alert) => (
                <li key={alert.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    <span className="font-medium text-slate-900">{alert.name}</span>
                    <span className="block text-xs text-slate-500">
                      {alert.dietaryTags.length ? alert.dietaryTags.join(', ') : 'Any food'} · within {alert.maxDistanceKm} km
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Delete alert ${alert.name}`}
                    disabled={remove.isPending}
                    onClick={() => void remove.mutateAsync(alert.id)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">{alerts.isLoading ? 'Loading...' : 'No saved alerts yet.'}</p>
          )}
        </div>
      </div>
    </Dialog>
  );
}

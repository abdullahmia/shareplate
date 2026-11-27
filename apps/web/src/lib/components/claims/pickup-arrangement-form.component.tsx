'use client';

import { CLAIM_ARRIVAL_EARLY_GRACE_MINUTES } from '@shareplate/common';
import * as React from 'react';
import { z } from 'zod';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormPhoneField } from '@/lib/components/common/form-phone-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useUpdatePickupArrangement } from '@/lib/services/claims/use-claim-actions.service';
import type { Claim } from '@/lib/types/claims.types';
import { Button } from '@/lib/ui/button.ui';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { defaultArrival } from './claim-form.component';

/**
 * Who collects the food and when (FR-29). The time must fall inside the pickup window; the
 * server checks it again and tells the Donor about changes to an accepted claim.
 */
export function PickupArrangementForm({ claim }: { claim: Claim }) {
  const update = useUpdatePickupArrangement();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const windowStart =
    new Date(claim.listing.pickupWindowStart).getTime() - CLAIM_ARRIVAL_EARLY_GRACE_MINUTES * 60_000;
  const windowEnd = new Date(claim.listing.pickupWindowEnd).getTime();

  const schema = React.useMemo(
    () =>
      z.object({
        collectorName: z.string().trim().min(2, 'Who will collect the food?').max(120),
        collectorPhone: z
          .string()
          .trim()
          .min(7, 'Enter the collector’s phone number')
          .max(20)
          .regex(/^\+?[0-9\s-]+$/, 'Enter a valid phone number'),
        estimatedArrivalAt: z
          .string()
          .min(1, 'Choose a pickup time')
          .refine((value) => {
            const time = new Date(value).getTime();
            return time >= Math.max(windowStart, Date.now() - 5 * 60_000) && time <= windowEnd;
          }, 'Choose a time within the pickup window'),
      }),
    [windowStart, windowEnd],
  );

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isDirty },
    reset,
  } = useZodForm(schema, {
    defaultValues: {
      collectorName: claim.collectorName ?? '',
      collectorPhone: claim.collectorPhone ?? '',
      estimatedArrivalAt: toDateTimeLocalValue(
        claim.estimatedArrivalAt ?? defaultArrival(claim.listing),
      ),
    },
  });

  const submit = handleSubmit(async (values) => {
    setErrorMsg(null);
    setSaved(false);
    try {
      await update.mutateAsync({
        id: claim.id,
        body: { ...values, estimatedArrivalAt: fromDateTimeLocalValue(values.estimatedArrivalAt) },
      });
      reset(values);
      setSaved(true);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not update the pickup details'));
    }
  });

  return (
    <section aria-labelledby="pickup-arrangement-title" className="space-y-3 rounded-xl border border-stone-200 bg-white p-5">
      <h2 id="pickup-arrangement-title" className="text-base font-medium text-stone-900">
        Collection details
      </h2>
      <form method="post" onSubmit={submit} noValidate aria-label="Collection details" className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormTextField
            id="pickup-collector-name"
            label="Collector name"
            autoComplete="name"
            error={errors.collectorName?.message}
            {...register('collectorName')}
          />
          <FormPhoneField
            control={control}
            name="collectorPhone"
            id="pickup-collector-phone"
            label="Collector phone"
            error={errors.collectorPhone?.message}
          />
          <FormTextField
            id="pickup-arrival"
            label="Estimated arrival"
            type="datetime-local"
            error={errors.estimatedArrivalAt?.message}
            {...register('estimatedArrivalAt')}
          />
        </div>
        <FormAlert variant="error" message={errorMsg} />
        <FormAlert variant="success" message={saved && !isDirty ? 'Collection details saved. The donor can see them.' : null} />
        <div className="flex justify-end">
          <Button type="submit" variant="outline" disabled={update.isPending || !isDirty}>
            {update.isPending ? 'Saving...' : 'Save collection details'}
          </Button>
        </div>
      </form>
    </section>
  );
}

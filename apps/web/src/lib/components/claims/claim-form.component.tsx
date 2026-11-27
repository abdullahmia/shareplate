'use client';

import { CLAIM_ARRIVAL_EARLY_GRACE_MINUTES } from '@shareplate/common';
import Link from 'next/link';
import * as React from 'react';
import { z } from 'zod';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormPhoneField } from '@/lib/components/common/form-phone-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useCreateClaim } from '@/lib/services/claims/use-create-claim.service';
import { useUiStore } from '@/lib/stores/ui.store';
import type { ListingDetail } from '@/lib/types/listings.types';
import { Button } from '@/lib/ui/button.ui';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { localizedName } from '@/lib/utils/localized-name.utils';

export interface ClaimFormProps {
  listing: ListingDetail;
  defaults?: { collectorName?: string; collectorPhone?: string };
  onClaimed?: () => void;
}

/** Default pickup time: 30 minutes from now, kept inside the pickup window. */
export function defaultArrival(listing: Pick<ListingDetail, 'pickupWindowStart' | 'pickupWindowEnd'>, now = new Date()) {
  const start = new Date(listing.pickupWindowStart).getTime();
  const end = new Date(listing.pickupWindowEnd).getTime();
  const target = Math.min(Math.max(now.getTime() + 30 * 60_000, start), end);
  return new Date(target);
}

/**
 * Claim part or all of a listing (FR-24): quantity defaults to everything left, plus who will
 * collect and when (FR-29). The server re-checks quantity and timing inside the claim
 * transaction, so a stale page can never over-claim.
 */
export function ClaimForm({ listing, defaults, onClaimed }: ClaimFormProps) {
  const locale = useUiStore((s) => s.locale);
  const createClaim = useCreateClaim();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const unit = localizedName(listing.unit, locale);
  const windowStart = new Date(listing.pickupWindowStart).getTime() - CLAIM_ARRIVAL_EARLY_GRACE_MINUTES * 60_000;
  const windowEnd = new Date(listing.pickupWindowEnd).getTime();

  const schema = React.useMemo(
    () =>
      z.object({
        quantity: z
          .number({ invalid_type_error: 'Enter a quantity' })
          .positive('Quantity must be greater than 0')
          .max(listing.remainingQuantity, `Only ${listing.remainingQuantity} ${unit} left`),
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
        noteToDonor: z.string().trim().max(500).optional(),
      }),
    [listing.remainingQuantity, unit, windowStart, windowEnd],
  );

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useZodForm(schema, {
    defaultValues: {
      quantity: listing.remainingQuantity,
      collectorName: defaults?.collectorName ?? '',
      collectorPhone: defaults?.collectorPhone ?? '',
      estimatedArrivalAt: toDateTimeLocalValue(defaultArrival(listing)),
      noteToDonor: '',
    },
  });

  const submit = handleSubmit(async (values) => {
    setErrorMsg(null);
    try {
      await createClaim.mutateAsync({
        listingId: listing.id,
        quantity: values.quantity,
        collectorName: values.collectorName,
        collectorPhone: values.collectorPhone,
        estimatedArrivalAt: fromDateTimeLocalValue(values.estimatedArrivalAt),
        noteToDonor: values.noteToDonor || undefined,
      });
      onClaimed?.();
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Could not submit your claim'));
    }
  });

  return (
    <form method="post" onSubmit={submit} noValidate aria-label="Claim this food" className="space-y-4">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FormTextField
          id="claim-quantity"
          label={`Quantity (${unit}, up to ${listing.remainingQuantity})`}
          type="number"
          inputMode="decimal"
          min={0}
          max={listing.remainingQuantity}
          step="any"
          error={errors.quantity?.message}
          {...register('quantity', { valueAsNumber: true })}
        />
        <FormTextField
          id="claim-arrival"
          label="Estimated pickup time"
          type="datetime-local"
          error={errors.estimatedArrivalAt?.message}
          {...register('estimatedArrivalAt')}
        />
        <FormTextField
          id="claim-collector-name"
          label="Collector name"
          autoComplete="name"
          error={errors.collectorName?.message}
          {...register('collectorName')}
        />
        <FormPhoneField
          control={control}
          name="collectorPhone"
          id="claim-collector-phone"
          label="Collector phone"
          error={errors.collectorPhone?.message}
        />
      </div>
      <FormTextareaField
        id="claim-note"
        label="Note to donor (optional)"
        rows={2}
        maxLength={500}
        error={errors.noteToDonor?.message}
        {...register('noteToDonor')}
      />
      <FormAlert variant="error" message={errorMsg} />
      <div className="flex justify-end">
        <Button type="submit" disabled={createClaim.isPending} className="w-full sm:w-auto">
          {createClaim.isPending ? 'Submitting...' : 'Submit claim'}
        </Button>
      </div>
    </form>
  );
}

/** Shown instead of the form to Recipients whose organization is not verified yet (FR-11). */
export function ClaimBlockedNotice() {
  return (
    <div role="status" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      Only verified organizations can claim food.{' '}
      <Link href={ROUTES.VERIFICATION} className="font-medium underline">
        Complete verification
      </Link>{' '}
      to start claiming.
    </div>
  );
}

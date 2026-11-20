'use client';

import { getListingTimingIssues } from '@shareplate/validations';
import Link from 'next/link';
import * as React from 'react';
import { z } from 'zod';
import { FormSection } from '@/lib/components/common/form-section.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { FOOD_SAFETY_GUIDELINES } from '@/lib/constants/listings.constants';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { Button } from '@/lib/ui/button.ui';
import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/utils/date.utils';

export interface ListingTimingValues {
  preparedAt: string;
  expiresAt: string;
  pickupWindowStart: string;
  pickupWindowEnd: string;
  autoAcceptFirstClaim: boolean;
  safetyConfirmed: true;
}

const required = (label: string) => z.string().min(1, `${label} is required`);

/** Same rules as the API (FR-15), applied to `datetime-local` values in the browser's zone. */
const timingFormSchema = z
  .object({
    preparedAt: required('Prepared-at time'),
    expiresAt: required('Expiry time'),
    pickupWindowStart: required('Pickup window start'),
    pickupWindowEnd: required('Pickup window end'),
    autoAcceptFirstClaim: z.boolean(),
    safetyConfirmed: z.boolean().refine((v) => v, {
      message: 'Please confirm the food is safe and fresh before publishing (NFR-22)',
    }),
  })
  .superRefine((values, ctx) => {
    for (const issue of getListingTimingIssues(values)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [issue.path], message: issue.message });
    }
  });

/** Sensible defaults so a first-time donor can move on quickly (NFR-15). */
export function defaultListingTimes(now: Date = new Date()) {
  const at = (hours: number) => new Date(now.getTime() + hours * 3_600_000).toISOString();
  return { preparedAt: at(0), pickupWindowStart: at(0), pickupWindowEnd: at(3), expiresAt: at(4) };
}

export interface ListingTimingStepProps {
  defaultValues?: Partial<ListingTimingValues>;
  onBack: () => void;
  onSubmit: (values: ListingTimingValues) => void;
}

/** Step 2: prepared/expiry/pickup times and the mandatory safety confirmation (FR-15, NFR-22). */
export function ListingTimingStep({ defaultValues, onBack, onSubmit }: ListingTimingStepProps) {
  const times = { ...defaultListingTimes(), ...defaultValues };
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useZodForm(timingFormSchema, {
    defaultValues: {
      preparedAt: toDateTimeLocalValue(times.preparedAt),
      expiresAt: toDateTimeLocalValue(times.expiresAt),
      pickupWindowStart: toDateTimeLocalValue(times.pickupWindowStart),
      pickupWindowEnd: toDateTimeLocalValue(times.pickupWindowEnd),
      autoAcceptFirstClaim: defaultValues?.autoAcceptFirstClaim ?? false,
      // Safety is always confirmed afresh, also when editing or repeating a listing
      safetyConfirmed: false,
    },
  });

  const submit = handleSubmit((values) =>
    onSubmit({
      preparedAt: fromDateTimeLocalValue(values.preparedAt),
      expiresAt: fromDateTimeLocalValue(values.expiresAt),
      pickupWindowStart: fromDateTimeLocalValue(values.pickupWindowStart),
      pickupWindowEnd: fromDateTimeLocalValue(values.pickupWindowEnd),
      autoAcceptFirstClaim: values.autoAcceptFirstClaim,
      safetyConfirmed: true,
    }),
  );

  return (
    <form method="post" onSubmit={submit} noValidate className="space-y-6">
      <FormSection title="Food timing" description="Recipients only see food that has not expired (FR-15, FR-19).">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormTextField
            id="listing-prepared-at"
            label="Prepared at"
            type="datetime-local"
            error={errors.preparedAt?.message}
            {...register('preparedAt')}
          />
          <FormTextField
            id="listing-expires-at"
            label="Expires / best before"
            type="datetime-local"
            error={errors.expiresAt?.message}
            {...register('expiresAt')}
          />
          <FormTextField
            id="listing-pickup-start"
            label="Pickup window start"
            type="datetime-local"
            error={errors.pickupWindowStart?.message}
            {...register('pickupWindowStart')}
          />
          <FormTextField
            id="listing-pickup-end"
            label="Pickup window end"
            type="datetime-local"
            error={errors.pickupWindowEnd?.message}
            {...register('pickupWindowEnd')}
          />
        </div>
        <label htmlFor="listing-auto-accept" className="flex items-start gap-2 text-sm text-slate-700">
          <input
            id="listing-auto-accept"
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            {...register('autoAcceptFirstClaim')}
          />
          <span>
            Auto-accept the first claim from a verified organization
            <span className="block text-xs text-slate-500">
              Saves you reviewing claims one by one (FR-25).
            </span>
          </span>
        </label>
      </FormSection>

      <section
        aria-labelledby="food-safety-title"
        className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-5"
      >
        <div>
          <h2 id="food-safety-title" className="text-base font-semibold text-amber-950">
            Food safety guidelines
          </h2>
          <p className="mt-0.5 text-xs text-amber-900">
            Please check each point before sharing.{' '}
            <Link href={ROUTES.PUBLIC.FOOD_SAFETY} target="_blank" className="font-medium underline">
              Read the full guidelines
            </Link>
          </p>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-amber-950">
          {FOOD_SAFETY_GUIDELINES.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ul>
        <label
          htmlFor="listing-safety-confirmed"
          className="flex items-start gap-2 rounded-lg border border-amber-300 bg-white p-3 text-sm font-medium text-slate-900"
        >
          <input
            id="listing-safety-confirmed"
            type="checkbox"
            aria-invalid={Boolean(errors.safetyConfirmed)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            {...register('safetyConfirmed')}
          />
          <span>I confirm this food is safe, fresh and has not been opened or visibly spoiled.</span>
        </label>
        {errors.safetyConfirmed && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {errors.safetyConfirmed.message}
          </p>
        )}
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" onClick={onBack}>
          Back
        </Button>
        <Button type="submit">Continue to Pickup</Button>
      </div>
    </form>
  );
}

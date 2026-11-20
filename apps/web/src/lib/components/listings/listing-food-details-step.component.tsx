'use client';

import { type ListingFoodDetailsInput, listingFoodDetailsSchema } from '@shareplate/validations';
import * as React from 'react';
import { Controller } from 'react-hook-form';
import { ChipToggleGroup } from '@/lib/components/common/chip-toggle-group.component';
import { FormSection } from '@/lib/components/common/form-section.component';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { DIETARY_TAG_OPTIONS } from '@/lib/constants/listings.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useUiStore } from '@/lib/stores/ui.store';
import type { ReferenceData } from '@/lib/types/listings.types';
import { Button } from '@/lib/ui/button.ui';
import { localizedName } from '@/lib/utils/localized-name.utils';
import { ListingPhotoUploader } from './listing-photo-uploader.component';

export interface ListingFoodDetailsStepProps {
  referenceData: ReferenceData;
  defaultValues?: Partial<ListingFoodDetailsInput>;
  /** "Repeat from past listing" quick-fill (FR-20), shown above the form in create mode. */
  templatePicker?: React.ReactNode;
  onSubmit: (values: ListingFoodDetailsInput) => void;
}

const toOptionalNumber = (value: unknown) =>
  value === '' || value === null || value === undefined ? undefined : Number(value);

/** Step 1: what the food is, tags, storage and photos (FR-14, FR-16). */
export function ListingFoodDetailsStep({
  referenceData,
  defaultValues,
  templatePicker,
  onSubmit,
}: ListingFoodDetailsStepProps) {
  const locale = useUiStore((s) => s.locale);
  const [photosBusy, setPhotosBusy] = React.useState(false);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useZodForm(listingFoodDetailsSchema, {
    defaultValues: {
      dietaryTags: [],
      allergenTags: [],
      photos: [],
      categoryId: '',
      unitId: referenceData.units[0]?.id ?? '',
      ...defaultValues,
    },
  });

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      {templatePicker}
      <FormSection title="What are you sharing?" description="Short and clear details help recipients decide quickly.">
        <FormTextField
          id="listing-title"
          label="Title"
          placeholder="e.g. Chicken biryani from tonight's event"
          error={errors.title?.message}
          {...register('title')}
        />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <FormSelectField
            id="listing-category"
            label="Food category"
            options={[
              { value: '', label: 'Select a category' },
              ...referenceData.categories.map((c) => ({ value: c.id, label: localizedName(c, locale) })),
            ]}
            error={errors.categoryId?.message}
            {...register('categoryId')}
          />
          <FormTextField
            id="listing-quantity"
            label="Quantity"
            type="number"
            inputMode="decimal"
            min={0}
            step="any"
            error={errors.quantity?.message}
            {...register('quantity', { setValueAs: toOptionalNumber })}
          />
          <FormSelectField
            id="listing-unit"
            label="Unit"
            options={referenceData.units.map((u) => ({ value: u.id, label: localizedName(u, locale) }))}
            error={errors.unitId?.message}
            {...register('unitId')}
          />
        </div>
        <FormTextareaField
          id="listing-description"
          label="Description (optional)"
          rows={2}
          placeholder="Anything else recipients should know"
          error={errors.description?.message}
          {...register('description')}
        />
      </FormSection>

      <FormSection title="Dietary, allergens & storage" description="Required so recipients can serve food safely (FR-16).">
        <Controller
          control={control}
          name="dietaryTags"
          render={({ field }) => (
            <ChipToggleGroup
              id="listing-dietary"
              label="Dietary tags"
              options={DIETARY_TAG_OPTIONS.map((o) => ({
                value: o.value,
                label: locale === 'bn' ? o.labelBn : o.labelEn,
              }))}
              value={field.value}
              onChange={field.onChange}
              error={errors.dietaryTags?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="allergenTags"
          render={({ field }) => (
            <ChipToggleGroup
              id="listing-allergens"
              label="Contains allergens"
              options={referenceData.allergenTags.map((a) => ({
                value: a.id,
                label: localizedName(a, locale),
              }))}
              value={field.value}
              onChange={field.onChange}
              error={errors.allergenTags?.message}
            />
          )}
        />
        <FormTextField
          id="listing-storage"
          label="Storage notes"
          placeholder="e.g. Kept hot in insulated containers / refrigerated"
          error={errors.storageNotes?.message}
          {...register('storageNotes')}
        />
      </FormSection>

      <FormSection title="Photos">
        <Controller
          control={control}
          name="photos"
          render={({ field }) => (
            <ListingPhotoUploader value={field.value} onChange={field.onChange} onBusyChange={setPhotosBusy} />
          )}
        />
      </FormSection>

      <div className="flex justify-end">
        <Button type="submit" disabled={photosBusy} className="w-full sm:w-auto">
          Continue to Safety & Timing
        </Button>
      </div>
    </form>
  );
}

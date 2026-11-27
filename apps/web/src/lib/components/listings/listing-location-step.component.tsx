'use client';

import { type ListingLocationInput, listingLocationSchema } from '@shareplate/validations';
import { Lock, MapPin } from 'lucide-react';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSection } from '@/lib/components/common/form-section.component';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import { FormPhoneField } from '@/lib/components/common/form-phone-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { FormTextareaField } from '@/lib/components/common/form-textarea-field.component';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useUiStore } from '@/lib/stores/ui.store';
import type { ReferenceData } from '@/lib/types/listings.types';
import { Button } from '@/lib/ui/button.ui';
import { localizedName } from '@/lib/utils/localized-name.utils';

/** Where the pickup pin came from, shown so the donor knows how precise it is. */
export type PinSource = 'device' | 'saved' | 'area';

export interface ListingLocationStepProps {
  referenceData: ReferenceData;
  defaultValues?: Partial<ListingLocationInput>;
  defaultPinSource?: PinSource;
  submitLabel: string;
  isSubmitting: boolean;
  errorMsg: string | null;
  onBack: () => void;
  onSubmit: (values: ListingLocationInput) => void;
}

/**
 * Step 3: pickup address & pin (FR-17). Uses the device location when allowed and falls back
 * to the saved address or the chosen area's centre when permission is denied (Sec 4.2).
 * The exact address stays private until the donor accepts a claim.
 */
export function ListingLocationStep({
  referenceData,
  defaultValues,
  defaultPinSource,
  submitLabel,
  isSubmitting,
  errorMsg,
  onBack,
  onSubmit,
}: ListingLocationStepProps) {
  const locale = useUiStore((s) => s.locale);
  const hasSavedPin = defaultValues?.lat !== undefined && defaultValues?.lng !== undefined;
  const [pinSource, setPinSource] = React.useState<PinSource | null>(
    hasSavedPin ? (defaultPinSource ?? 'saved') : null,
  );
  const [locating, setLocating] = React.useState(false);
  const [geoMessage, setGeoMessage] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useZodForm(listingLocationSchema, {
    defaultValues: { areaId: '', ...defaultValues },
  });
  const areaId = watch('areaId');
  const area = referenceData.areas.find((a) => a.id === areaId);

  // Without a device or saved pin, the area centre keeps distance search working
  React.useEffect(() => {
    if (area && (pinSource === null || pinSource === 'area')) {
      setValue('lat', area.lat);
      setValue('lng', area.lng);
      setPinSource('area');
    }
  }, [area, pinSource, setValue]);

  const useDeviceLocation = () => {
    if (!('geolocation' in navigator)) {
      setGeoMessage('Location is not available on this device. Your address and area will be used.');
      return;
    }
    setLocating(true);
    setGeoMessage(null);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setValue('lat', Number(position.coords.latitude.toFixed(6)));
        setValue('lng', Number(position.coords.longitude.toFixed(6)));
        setPinSource('device');
        setLocating(false);
      },
      () => {
        setGeoMessage(
          'Location permission was denied. No problem — enter the address and choose the area instead.',
        );
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const pinLabel: Record<PinSource, string> = {
    device: 'Pin set from your current location',
    saved: 'Pin set from your saved pickup location',
    area: `Pin set to the centre of ${area ? localizedName(area, locale) : 'the area'}`,
  };
  const pinError = errors.lat?.message || errors.lng?.message;

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <FormSection title="Pickup location" description="Pre-filled from your profile — check it is where the food will be collected.">
        <FormSelectField
          id="listing-area"
          label="Area"
          options={[
            { value: '', label: 'Select an area' },
            ...referenceData.areas.map((a) => ({ value: a.id, label: localizedName(a, locale) })),
          ]}
          error={errors.areaId?.message}
          {...register('areaId')}
        />
        <FormTextField
          id="listing-address"
          label="Exact pickup address"
          autoComplete="street-address"
          placeholder="House 12, Road 5, Dhanmondi, Dhaka"
          error={errors.exactAddress?.message}
          {...register('exactAddress')}
        />
        <div className="flex flex-col gap-2 rounded-lg border border-stone-200 bg-stone-50 p-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2 text-sm text-stone-700" role="status">
            <MapPin strokeWidth={1.5} className="h-4 w-4 shrink-0 text-stone-500" aria-hidden="true" />
            {pinSource ? pinLabel[pinSource] : 'No pin yet — choose an area or use your location'}
          </p>
          <Button variant="outline" size="sm" disabled={locating} onClick={useDeviceLocation}>
            {locating ? 'Locating...' : 'Use my current location'}
          </Button>
        </div>
        <FormAlert variant="info" message={geoMessage} />
        {pinError && !areaId && (
          <p role="alert" className="text-xs font-medium text-red-600">
            Choose an area or use your current location to set the pickup pin.
          </p>
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormPhoneField
            control={control}
            name="contactPhone"
            id="listing-contact-phone"
            label="Contact phone for pickup"
            error={errors.contactPhone?.message}
          />
        </div>
        <FormTextareaField
          id="listing-pickup-instructions"
          label="Pickup instructions (optional)"
          rows={2}
          placeholder="e.g. Ask for the manager at the back entrance"
          error={errors.pickupInstructions?.message}
          {...register('pickupInstructions')}
        />
        <p className="flex items-start gap-2 rounded-lg bg-emerald-50 p-3 text-xs text-emerald-900">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          Exact address is hidden until you accept a claim. Recipients only see the area and an
          approximate point on the map.
        </p>
      </FormSection>

      <FormAlert variant="error" message={errorMsg} />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" disabled={isSubmitting} onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  );
}

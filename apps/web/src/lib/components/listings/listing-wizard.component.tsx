'use client';

import type {
  CreateListingInput,
  ListingFoodDetailsInput,
  ListingLocationInput,
} from '@shareplate/validations';
import * as React from 'react';
import { ErrorState } from '@/lib/components/common/error-state.component';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { LoadingSkeleton } from '@/lib/components/common/loading-skeleton.component';
import { Select } from '@/lib/ui/select.ui';
import { Label } from '@/lib/ui/label.ui';
import { LISTING_WIZARD_STEPS } from '@/lib/constants/listings.constants';
import { ApiClientError } from '@/lib/config/api-error.config';
import { useCreateListing } from '@/lib/services/listings/use-create-listing.service';
import { useGetListingTemplate } from '@/lib/services/listings/use-get-listing.service';
import { useGetMyListings } from '@/lib/services/listings/use-get-my-listings.service';
import { useUpdateListing } from '@/lib/services/listings/use-manage-listing.service';
import { useGetMyProfile } from '@/lib/services/profile/use-get-my-profile.service';
import { useGetReferenceData } from '@/lib/services/reference-data/use-get-reference-data.service';
import type { ListingDetail, ListingTemplate } from '@/lib/types/listings.types';
import { cn } from '@/lib/utils/cn.utils';
import { formatLocalDateTime } from '@/lib/utils/date.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { ListingFoodDetailsStep } from './listing-food-details-step.component';
import { ListingLocationStep, type PinSource } from './listing-location-step.component';
import { ListingTimingStep, type ListingTimingValues } from './listing-timing-step.component';

type TimingDefaults = Partial<Omit<ListingTimingValues, 'safetyConfirmed'>>;

interface WizardValues {
  food?: Partial<ListingFoodDetailsInput>;
  timing?: TimingDefaults;
  location?: Partial<ListingLocationInput>;
  pinSource?: PinSource;
}

export type ListingWizardProps =
  | { mode: 'create'; initialTemplateId?: string | null; onCompleted: (listing: ListingDetail) => void }
  | { mode: 'edit'; listing: ListingDetail; onCompleted: (listing: ListingDetail) => void };

function valuesFromTemplate(t: ListingTemplate): WizardValues {
  return {
    food: {
      title: t.title,
      description: t.description,
      categoryId: t.categoryId,
      quantity: t.quantity,
      unitId: t.unitId,
      dietaryTags: t.dietaryTags,
      allergenTags: t.allergenTags,
      storageNotes: t.storageNotes,
      photos: t.photos,
    },
    timing: {
      preparedAt: t.preparedAt,
      expiresAt: t.expiresAt,
      pickupWindowStart: t.pickupWindowStart,
      pickupWindowEnd: t.pickupWindowEnd,
      autoAcceptFirstClaim: t.autoAcceptFirstClaim,
    },
    location: {
      areaId: t.areaId,
      exactAddress: t.exactAddress,
      lat: t.lat,
      lng: t.lng,
      pickupInstructions: t.pickupInstructions,
      contactPhone: t.contactPhone,
    },
    pinSource: 'saved',
  };
}

function valuesFromListing(listing: ListingDetail): WizardValues {
  const location = listing.privateLocation;
  return {
    food: {
      title: listing.title,
      description: listing.description ?? undefined,
      categoryId: listing.category.id,
      quantity: listing.quantity,
      unitId: listing.unit.id,
      dietaryTags: listing.dietaryTags,
      allergenTags: listing.allergens.map((a) => a.id),
      storageNotes: listing.storageNotes,
      photos: listing.photos,
    },
    timing: {
      preparedAt: listing.preparedAt,
      expiresAt: listing.expiresAt,
      pickupWindowStart: listing.pickupWindowStart,
      pickupWindowEnd: listing.pickupWindowEnd,
      autoAcceptFirstClaim: listing.autoAcceptFirstClaim,
    },
    location: {
      areaId: listing.area.id,
      exactAddress: location?.exactAddress,
      lat: location?.lat,
      lng: location?.lng,
      pickupInstructions: location?.pickupInstructions ?? undefined,
      contactPhone: location?.contactPhone,
    },
    pinSource: 'saved',
  };
}

function describeApiError(err: unknown, fallback: string): string {
  const message = extractFormErrorMessage(err, fallback);
  if (err instanceof ApiClientError && err.details && typeof err.details === 'object') {
    const fieldMessages = Object.values(err.details as Record<string, string[]>).flat();
    if (fieldMessages.length > 0 && !fieldMessages.includes(message)) {
      return `${message}: ${fieldMessages.join(' ')}`;
    }
  }
  return message;
}

/**
 * The 3-step listing flow (UI-3, NFR-15): food details, safety & timing, pickup & publish.
 * Used to post a new listing, repeat a past one (FR-20) and edit an existing one (FR-18).
 * Nothing is saved until the last step.
 */
export function ListingWizard(props: ListingWizardProps) {
  const isEdit = props.mode === 'edit';
  const reference = useGetReferenceData();
  const profile = useGetMyProfile();
  const createMutation = useCreateListing();
  const updateMutation = useUpdateListing();

  const [step, setStep] = React.useState(0);
  const [values, setValues] = React.useState<WizardValues>(() =>
    props.mode === 'edit' ? valuesFromListing(props.listing) : {},
  );
  const [templateId, setTemplateId] = React.useState<string | null>(
    props.mode === 'create' ? (props.initialTemplateId ?? null) : null,
  );
  const [appliedTemplateId, setAppliedTemplateId] = React.useState<string | null>(null);
  const [formKey, setFormKey] = React.useState(0);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const template = useGetListingTemplate(isEdit ? null : templateId);
  const pastListings = useGetMyListings({ tab: 'all', limit: 20 });

  // Apply a chosen template once it loads; remount the step forms with its values
  React.useEffect(() => {
    if (template.data && template.data.templateSourceId !== appliedTemplateId) {
      setValues(valuesFromTemplate(template.data));
      setAppliedTemplateId(template.data.templateSourceId);
      setFormKey((k) => k + 1);
      setStep(0);
    }
  }, [template.data, appliedTemplateId]);

  if (reference.isLoading || (!isEdit && profile.isLoading)) {
    return <LoadingSkeleton rows={5} />;
  }
  if (reference.isError || !reference.data) {
    return (
      <ErrorState
        message={extractFormErrorMessage(reference.error, 'Could not load food categories')}
        onRetry={() => void reference.refetch()}
      />
    );
  }

  // New listings start from the donor's saved address and phone (FR-05)
  const profileLocation: Partial<ListingLocationInput> =
    !isEdit && !appliedTemplateId && profile.data
      ? {
          areaId: profile.data.privateDetails.areaId ?? undefined,
          exactAddress: profile.data.privateDetails.addressLine ?? undefined,
          lat: profile.data.privateDetails.lat ?? undefined,
          lng: profile.data.privateDetails.lng ?? undefined,
          contactPhone: profile.data.phone ?? profile.data.privateDetails.secondaryPhone ?? undefined,
        }
      : {};
  const locationDefaults = { ...profileLocation, ...values.location };

  const handlePublish = async (location: ListingLocationInput) => {
    setValues((v) => ({ ...v, location }));
    setErrorMsg(null);
    const { food, timing } = values;
    if (!food || !timing) return;
    const payload = {
      ...(food as ListingFoodDetailsInput),
      ...(timing as Omit<ListingTimingValues, 'safetyConfirmed'>),
      ...location,
      safetyConfirmed: true as const,
    };
    try {
      if (props.mode === 'edit') {
        const listing = await updateMutation.mutateAsync({
          id: props.listing.id,
          body: {
            ...payload,
            description: payload.description || null,
            pickupInstructions: payload.pickupInstructions || null,
          },
        });
        props.onCompleted(listing);
      } else {
        const body: CreateListingInput = {
          ...payload,
          templateSourceId: appliedTemplateId ?? undefined,
        };
        props.onCompleted(await createMutation.mutateAsync(body));
      }
    } catch (err) {
      setErrorMsg(describeApiError(err, isEdit ? 'Could not save your changes' : 'Could not publish your listing'));
    }
  };

  const templatePicker =
    !isEdit && (pastListings.data?.items.length ?? 0) > 0 ? (
      <div className="space-y-1.5 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/60 p-4">
        <Label htmlFor="listing-template">Repeat from past listing (optional)</Label>
        <Select
          id="listing-template"
          value={templateId ?? ''}
          onChange={(e) => setTemplateId(e.target.value || null)}
        >
          <option value="">Start from scratch</option>
          {pastListings.data!.items.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title} — {formatLocalDateTime(item.createdAt)}
            </option>
          ))}
        </Select>
        {template.isFetching && <p className="text-xs text-slate-600">Loading listing...</p>}
        {appliedTemplateId && !template.isFetching && (
          <p className="text-xs text-emerald-800">
            Details copied. Check the times and confirm food safety again before publishing.
          </p>
        )}
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      <ol aria-label="Listing steps" className="grid grid-cols-3 gap-2">
        {LISTING_WIZARD_STEPS.map((label, idx) => (
          <li
            key={label}
            aria-current={idx === step ? 'step' : undefined}
            className={cn(
              'rounded-lg border px-2 py-2 text-xs font-medium sm:px-3 sm:text-sm',
              idx === step && 'border-emerald-600 bg-emerald-50 text-emerald-800',
              idx < step && 'border-emerald-200 bg-white text-emerald-700',
              idx > step && 'border-slate-200 bg-white text-slate-500',
            )}
          >
            <span className="mr-1 font-semibold">{idx + 1}.</span>
            {label}
          </li>
        ))}
      </ol>

      {template.isError && (
        <FormAlert variant="error" message={extractFormErrorMessage(template.error, 'Could not load that listing')} />
      )}

      {step === 0 && (
        <ListingFoodDetailsStep
          key={`food-${formKey}`}
          referenceData={reference.data}
          defaultValues={values.food}
          templatePicker={templatePicker}
          onSubmit={(food) => {
            setValues((v) => ({ ...v, food }));
            setStep(1);
          }}
        />
      )}
      {step === 1 && (
        <ListingTimingStep
          key={`timing-${formKey}`}
          defaultValues={values.timing}
          onBack={() => setStep(0)}
          onSubmit={({ safetyConfirmed: _confirmed, ...timing }) => {
            setValues((v) => ({ ...v, timing }));
            setStep(2);
          }}
        />
      )}
      {step === 2 && (
        <ListingLocationStep
          key={`location-${formKey}`}
          referenceData={reference.data}
          defaultValues={locationDefaults}
          defaultPinSource={values.pinSource}
          submitLabel={isEdit ? 'Save Changes' : 'Publish Listing'}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          errorMsg={errorMsg}
          onBack={() => setStep(1)}
          onSubmit={(location) => void handlePublish(location)}
        />
      )}
    </div>
  );
}

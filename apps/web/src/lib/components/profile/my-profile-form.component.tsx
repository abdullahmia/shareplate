'use client';

import { DONOR_TYPES } from '@shareplate/common';
import { updateProfileSchema, type UpdateProfileInput } from '@shareplate/validations';
import Link from 'next/link';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSection } from '@/lib/components/common/form-section.component';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import { FormPhoneField } from '@/lib/components/common/form-phone-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useUpdateMyProfile } from '@/lib/services/profile/use-update-my-profile.service';
import { useSessionStore } from '@/lib/stores/session.store';
import { useUiStore } from '@/lib/stores/ui.store';
import { Button } from '@/lib/ui/button.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export function MyProfileForm() {
  const user = useSessionStore((s) => s.user);
  const locale = useUiStore((s) => s.locale);
  const setLocale = useUiStore((s) => s.setLocale);
  const updateProfileMutation = useUpdateMyProfile();

  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useZodForm(updateProfileSchema, {
    defaultValues: {
      name: user?.name ?? '',
      phone: user?.phone ?? undefined,
      language: locale,
      addressLine: '',
    },
  });

  const onSubmit = async (values: UpdateProfileInput) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (values.language) {
        setLocale(values.language);
      }
      await updateProfileMutation.mutateAsync(values);
      setSuccessMsg('Profile updated.');
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Failed to update profile'));
    }
  };

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <FormAlert variant="error" message={errorMsg} />
      <FormAlert variant="success" message={successMsg} />

      <FormSection
        title="Personal & organization details"
        description="Update your display name, contact phone, and preferred language."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormTextField
            id="profile-name"
            label="Full name / organization name"
            error={errors.name?.message}
            {...register('name')}
          />

          <FormTextField
            id="profile-phone"
            label="Primary phone"
            placeholder="+8801711000000"
            error={errors.phone?.message}
            {...register('phone')}
          />

          <FormSelectField
            id="profile-donor-type"
            label="Donor category"
            options={DONOR_TYPES.map((t) => ({
              value: t,
              label: t.charAt(0).toUpperCase() + t.slice(1),
            }))}
            error={errors.donorType?.message}
            {...register('donorType')}
          />

          <FormSelectField
            id="profile-language"
            label="Interface language"
            options={[
              { value: 'en', label: 'English (EN)' },
              { value: 'bn', label: 'বাংলা (BN)' },
            ]}
            error={errors.language?.message}
            {...register('language')}
          />
        </div>
      </FormSection>

      <FormSection
        title="Default address & private contact"
        description="Your exact street address is kept private and revealed only to a matched Recipient after a claim is accepted (NFR-12, FR-17)."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormTextField
            id="profile-address"
            label="Street address"
            placeholder="House 12, Road 5, Dhanmondi, Dhaka"
            error={errors.addressLine?.message}
            {...register('addressLine')}
          />
          <FormPhoneField
            control={control}
            name="secondaryPhone"
            id="profile-secondary-phone"
            label="Secondary pickup phone"
            error={errors.secondaryPhone?.message}
          />
        </div>
      </FormSection>

      <FormSection
        title="Notification preferences"
        description="Choose email and SMS for each event."
      >
        <Link href={ROUTES.NOTIFICATION_SETTINGS} className="text-sm font-medium text-stone-900 underline decoration-stone-900/30 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900">
          Manage notification settings
        </Link>
      </FormSection>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting || updateProfileMutation.isPending}>
          {updateProfileMutation.isPending ? 'Saving...' : 'Save changes'}
        </Button>
      </div>
    </form>
  );
}

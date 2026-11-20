'use client';

import { DONOR_TYPES } from '@shareplate/common';
import { updateProfileSchema, type UpdateProfileInput } from '@shareplate/validations';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSection } from '@/lib/components/common/form-section.component';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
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
  const [prefs, setPrefs] = React.useState([
    { eventType: 'claim_received', label: 'Claim Received', inApp: true, email: true, sms: false, webPush: false },
    { eventType: 'claim_accepted', label: 'Claim Accepted', inApp: true, email: true, sms: true, webPush: false },
    { eventType: 'pickup_reminder_1h', label: '1-Hour Pickup Reminder', inApp: true, email: true, sms: true, webPush: false },
    { eventType: 'handover_completed', label: 'Handover Completed', inApp: true, email: true, sms: false, webPush: false },
  ]);

  const {
    register,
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

  const togglePref = (index: number, channel: 'email' | 'sms' | 'webPush') => {
    setPrefs((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, [channel]: !item[channel] } : item)),
    );
  };

  const onSubmit = async (values: UpdateProfileInput) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      if (values.language) {
        setLocale(values.language);
      }
      await updateProfileMutation.mutateAsync({
        ...values,
        notificationPreferences: prefs.map(({ eventType, inApp, email, sms, webPush }) => ({
          eventType,
          inApp,
          email,
          sms,
          webPush,
        })),
      });
      setSuccessMsg('Profile and notification preferences updated.');
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Failed to update profile'));
    }
  };

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <FormAlert variant="error" message={errorMsg} />
      <FormAlert variant="success" message={successMsg} />

      <FormSection
        title="Personal & Organization Details"
        description="Update your display name, contact phone, and preferred language (FR-05)."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormTextField
            id="profile-name"
            label="Full Name / Organization Name"
            error={errors.name?.message}
            {...register('name')}
          />

          <FormTextField
            id="profile-phone"
            label="Primary Phone"
            placeholder="+8801711000000"
            error={errors.phone?.message}
            {...register('phone')}
          />

          <FormSelectField
            id="profile-donor-type"
            label="Donor Category"
            options={DONOR_TYPES.map((t) => ({
              value: t,
              label: t.charAt(0).toUpperCase() + t.slice(1),
            }))}
            error={errors.donorType?.message}
            {...register('donorType')}
          />

          <FormSelectField
            id="profile-language"
            label="Interface Language (UI-5)"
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
        title="Default Address & Private Contact"
        description="Your exact street address is kept private and revealed only to a matched Recipient after a claim is accepted (NFR-12, FR-17)."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormTextField
            id="profile-address"
            label="Street Address"
            placeholder="House 12, Road 5, Dhanmondi, Dhaka"
            error={errors.addressLine?.message}
            {...register('addressLine')}
          />
          <FormTextField
            id="profile-secondary-phone"
            label="Secondary Pickup Phone"
            placeholder="+88018..."
            error={errors.secondaryPhone?.message}
            {...register('secondaryPhone')}
          />
        </div>
      </FormSection>

      <FormSection
        title="Notification Preferences"
        description="Choose how you want to be notified for each event (FR-05, FR-42)."
      >
        <div className="divide-y divide-slate-200 text-sm">
          {prefs.map((pref, idx) => (
            <div key={pref.eventType} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
              <span className="font-medium text-slate-800">{pref.label}</span>
              <div className="flex items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5">
                  <input type="checkbox" checked disabled className="h-4 w-4 rounded" />
                  <span>In-App</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pref.email}
                    onChange={() => togglePref(idx, 'email')}
                    className="h-4 w-4 rounded"
                  />
                  <span>Email</span>
                </label>
                <label className="inline-flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={pref.sms}
                    onChange={() => togglePref(idx, 'sms')}
                    className="h-4 w-4 rounded"
                  />
                  <span>SMS</span>
                </label>
              </div>
            </div>
          ))}
        </div>
      </FormSection>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting || updateProfileMutation.isPending}>
          {updateProfileMutation.isPending ? 'Saving...' : 'Save Changes'}
        </Button>
      </div>
    </form>
  );
}

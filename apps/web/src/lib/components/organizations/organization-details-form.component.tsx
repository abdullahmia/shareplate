'use client';

import {
  DONOR_ORGANIZATION_TYPES,
  type OrganizationRole,
  RECIPIENT_ORGANIZATION_TYPES,
} from '@shareplate/common';
import { type CreateOrganizationInput, createOrganizationSchema } from '@shareplate/validations';
import * as React from 'react';
import { FormSection } from '@/lib/components/common/form-section.component';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ORGANIZATION_TYPE_LABELS } from '@/lib/constants/organizations.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { Button } from '@/lib/ui/button.ui';

export interface OrganizationDetailsFormProps {
  orgRole: OrganizationRole;
  defaultValues?: Partial<CreateOrganizationInput>;
  submitLabel: string;
  isSubmitting?: boolean;
  onSubmit: (values: CreateOrganizationInput) => void | Promise<void>;
  secondaryAction?: React.ReactNode;
}

const toOptionalNumber = (value: unknown) =>
  value === '' || value === null || value === undefined ? undefined : Number(value);

/**
 * Organization registration details (FR-09, FR-13). Organization types are limited to
 * the ones valid for the account's role.
 */
export function OrganizationDetailsForm({
  orgRole,
  defaultValues,
  submitLabel,
  isSubmitting,
  onSubmit,
  secondaryAction,
}: OrganizationDetailsFormProps) {
  const isRecipient = orgRole === 'recipient';
  const orgTypes = isRecipient ? RECIPIENT_ORGANIZATION_TYPES : DONOR_ORGANIZATION_TYPES;

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useZodForm(createOrganizationSchema, {
    defaultValues: {
      orgType: orgTypes[0],
      ...defaultValues,
      orgRole,
    },
  });

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-6">
      <FormSection
        title={isRecipient ? 'Organization Details' : 'Business Details'}
        description={
          isRecipient
            ? 'Tell us about your organization. Administrators use this to verify you before you can claim food (FR-09).'
            : 'Verified businesses earn a Verified badge shown to recipient organizations (FR-13).'
        }
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormTextField
            id="org-name"
            label={isRecipient ? 'Organization Name' : 'Business Name'}
            placeholder={isRecipient ? 'Asha Shelter Home' : 'Kacchi Bhai Restaurant'}
            error={errors.name?.message}
            {...register('name')}
          />
          <FormSelectField
            id="org-type"
            label={isRecipient ? 'Organization Type' : 'Business Type'}
            options={orgTypes.map((type) => ({
              value: type,
              label: ORGANIZATION_TYPE_LABELS[type],
            }))}
            error={errors.orgType?.message}
            {...register('orgType')}
          />
          <FormTextField
            id="org-registration-number"
            label={isRecipient ? 'Registration Number' : 'Trade License Number'}
            placeholder={
              isRecipient ? 'NGO Affairs Bureau / Social Welfare reg. no.' : 'TRAD/DNCC/012345/2024'
            }
            error={errors.registrationNumber?.message}
            {...register('registrationNumber')}
          />
          {isRecipient && (
            <FormTextField
              id="org-beneficiaries"
              label="Estimated Beneficiaries (people served)"
              type="number"
              min={1}
              inputMode="numeric"
              error={errors.estimatedBeneficiaries?.message}
              {...register('estimatedBeneficiaries', { setValueAs: toOptionalNumber })}
            />
          )}
        </div>
      </FormSection>

      <FormSection
        title="Contact & Address"
        description="Visible only to you and Shareplat administrators (NFR-12)."
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <FormTextField
            id="org-contact-person"
            label="Contact Person"
            autoComplete="name"
            error={errors.contactPersonName?.message}
            {...register('contactPersonName')}
          />
          <FormTextField
            id="org-contact-phone"
            label="Contact Phone"
            type="tel"
            autoComplete="tel"
            placeholder="+8801711000000"
            error={errors.contactPhone?.message}
            {...register('contactPhone')}
          />
          <div className="sm:col-span-2">
            <FormTextField
              id="org-address"
              label="Address"
              autoComplete="street-address"
              placeholder="House 12, Road 5, Dhanmondi, Dhaka"
              error={errors.addressLine?.message}
              {...register('addressLine')}
            />
          </div>
        </div>
      </FormSection>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {secondaryAction}
        <Button type="submit" disabled={isSubmitting}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}

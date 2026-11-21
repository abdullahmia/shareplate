'use client';

import { DONOR_TYPES } from '@shareplate/common';
import { registerSchema, type RegisterInput } from '@shareplate/validations';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useRegister } from '@/lib/services/auth/use-register.service';
import { Button } from '@/lib/ui/button.ui';
import { Tabs } from '@/lib/ui/tabs.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { OTP_IDENTIFIER_PARAM } from './otp-verify-form.component';

export interface RegisterFormProps {
  onSuccess?: (identifier: string) => void;
  /** Preselected role, e.g. from the home page "Register as Recipient NGO" link. */
  defaultRole?: 'donor' | 'recipient';
}

/** Blank optional contact fields mean "not provided", not an empty (invalid) value. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

export function RegisterForm({ onSuccess, defaultRole = 'donor' }: RegisterFormProps) {
  const router = useRouter();
  const registerMutation = useRegister();
  const [serverError, setServerError] = React.useState<string | null>(null);
  const [registeredIdentifier, setRegisteredIdentifier] = React.useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useZodForm(registerSchema, {
    defaultValues: {
      name: '',
      email: '',
      phone: undefined,
      password: '',
      role: defaultRole,
      donorType: 'restaurant',
      termsAccepted: undefined as unknown as true,
    },
  });

  const selectedRole = watch('role');

  const onSubmit = async (values: RegisterInput) => {
    setServerError(null);
    const cleanedPayload: RegisterInput = {
      ...values,
      email: values.email?.trim() ? values.email.trim() : undefined,
      phone: values.phone?.trim() ? values.phone.trim() : undefined,
    };

    try {
      await registerMutation.mutateAsync(cleanedPayload);
      const id = cleanedPayload.email ?? cleanedPayload.phone ?? '';
      setRegisteredIdentifier(id);
      onSuccess?.(id);
      router.push(`${ROUTES.VERIFY_OTP}?${OTP_IDENTIFIER_PARAM}=${encodeURIComponent(id)}`);
    } catch (err) {
      setServerError(extractFormErrorMessage(err, 'Failed to register account'));
    }
  };

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
      <div className="space-y-1.5">
        <span className="text-xs font-medium text-slate-700">I am registering as a:</span>
        <Tabs
          value={selectedRole}
          onValueChange={(val) => setValue('role', val as 'donor' | 'recipient')}
          tabs={[
            { value: 'donor', label: 'Food Donor' },
            { value: 'recipient', label: 'Recipient Organization' },
          ]}
          className="w-full"
        />
      </div>

      <FormAlert variant="error" message={serverError} />
      {registeredIdentifier && (
        <FormAlert
          variant="success"
          message={`Account created! A 6-digit OTP has been sent to ${registeredIdentifier}.`}
        />
      )}

      <FormTextField
        id="register-name"
        label={selectedRole === 'recipient' ? 'Organization / Contact Name' : 'Full Name or Business Name'}
        placeholder="e.g. Green Kitchen or Asha Foundation"
        error={errors.name?.message}
        {...register('name')}
      />

      {selectedRole === 'donor' && (
        <FormSelectField
          id="register-donor-type"
          label="Donor Type"
          options={DONOR_TYPES.map((t) => ({
            value: t,
            label: t.charAt(0).toUpperCase() + t.slice(1),
          }))}
          error={errors.donorType?.message}
          {...register('donorType')}
        />
      )}

      <FormTextField
        id="register-email"
        type="email"
        label="Email Address"
        placeholder="name@organization.org"
        error={errors.email?.message}
        {...register('email', { setValueAs: blankToUndefined })}
      />

      <FormTextField
        id="register-phone"
        type="tel"
        label="Phone Number (optional if email provided)"
        placeholder="+8801711000000"
        error={errors.phone?.message}
        {...register('phone', { setValueAs: blankToUndefined })}
      />

      <FormTextField
        id="register-password"
        type="password"
        label="Password (minimum 8 characters)"
        placeholder="••••••••"
        error={errors.password?.message}
        {...register('password')}
      />

      <div className="space-y-1">
        <label htmlFor="register-terms" className="flex items-start gap-2 text-xs text-slate-700">
          <input
            id="register-terms"
            type="checkbox"
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600"
            {...register('termsAccepted')}
          />
          <span>
            I agree to the{' '}
            <Link href={ROUTES.PUBLIC.TERMS} className="font-medium text-emerald-700 underline">
              Terms of Use
            </Link>{' '}
            and{' '}
            <Link href={ROUTES.PUBLIC.PRIVACY} className="font-medium text-emerald-700 underline">
              Privacy Policy
            </Link>{' '}
            (NFR-13).
          </span>
        </label>
        {errors.termsAccepted && (
          <p role="alert" className="text-xs font-medium text-red-600">
            {errors.termsAccepted.message}
          </p>
        )}
      </div>

      <Button
        type="submit"
        className="w-full"
        disabled={isSubmitting || registerMutation.isPending}
      >
        {registerMutation.isPending ? 'Creating account...' : 'Create Account & Send OTP'}
      </Button>

      <p className="text-center text-xs text-slate-600">
        Already have an account?{' '}
        <Link href={ROUTES.LOGIN} className="font-semibold text-emerald-700 hover:underline">
          Sign In
        </Link>
      </p>
    </form>
  );
}

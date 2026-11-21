'use client';

import { DONOR_TYPES } from '@shareplate/common';
import { registerSchema, type RegisterInput } from '@shareplate/validations';
import { Building2, Check, HandHeart, Lock, Mail, Phone, Store, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormSelectField } from '@/lib/components/common/form-select-field.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { ROUTES } from '@/lib/constants/routes.constants';
import { useZodForm } from '@/lib/hooks/use-zod-form.hook';
import { useRegister } from '@/lib/services/auth/use-register.service';
import { cn } from '@/lib/utils/cn.utils';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import {
  AuthHeader,
  AuthSubmitButton,
  authInputClass,
  authLinkClass,
  PasswordField,
  PasswordStrengthMeter,
} from './auth-ui.component';
import { OTP_IDENTIFIER_PARAM } from './otp-verify-form.component';

export interface RegisterFormProps {
  onSuccess?: (identifier: string) => void;
  /** Preselected role, e.g. from the home page "Register as Recipient NGO" link. */
  defaultRole?: 'donor' | 'recipient';
}

type Role = 'donor' | 'recipient';

const ROLE_OPTIONS: { value: Role; label: string; description: string; icon: LucideIcon }[] = [
  { value: 'donor', label: 'Food Donor', description: 'Share surplus meals and groceries', icon: Store },
  { value: 'recipient', label: 'Recipient organization', description: 'Claim food for the people you serve', icon: HandHeart },
];

/** Blank optional contact fields mean "not provided", not an empty (invalid) value. */
const blankToUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

/**
 * Donor / recipient choice as two cards, keeping the WAI-ARIA tab pattern: arrow, Home and End
 * keys switch roles, and each tab is named by its title alone.
 */
function RolePicker({ value, onChange }: { value: Role; onChange: (role: Role) => void }) {
  const listRef = React.useRef<HTMLDivElement>(null);
  const baseId = React.useId();

  const select = (index: number) => {
    const option = ROLE_OPTIONS[(index + ROLE_OPTIONS.length) % ROLE_OPTIONS.length]!;
    onChange(option.value);
    listRef.current?.querySelector<HTMLButtonElement>(`[data-value="${option.value}"]`)?.focus();
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const current = ROLE_OPTIONS.findIndex((option) => option.value === value);
    const moves: Record<string, number> = {
      ArrowRight: current + 1,
      ArrowDown: current + 1,
      ArrowLeft: current - 1,
      ArrowUp: current - 1,
      Home: 0,
      End: ROLE_OPTIONS.length - 1,
    };
    const next = moves[event.key];
    if (next === undefined) return;
    event.preventDefault();
    select(next);
  };

  return (
    <div className="space-y-2">
      <p id={`${baseId}-label`} className="text-sm font-medium text-stone-700">
        I am registering as a:
      </p>
      <div
        ref={listRef}
        role="tablist"
        aria-labelledby={`${baseId}-label`}
        onKeyDown={onKeyDown}
        className="grid grid-cols-2 gap-3"
      >
        {ROLE_OPTIONS.map((option) => {
          const active = option.value === value;
          const Icon = option.icon;
          return (
            <button
              key={option.value}
              type="button"
              role="tab"
              data-value={option.value}
              aria-selected={active}
              aria-labelledby={`${baseId}-${option.value}-title`}
              aria-describedby={`${baseId}-${option.value}-desc`}
              tabIndex={active ? 0 : -1}
              onClick={() => onChange(option.value)}
              className={cn(
                'group relative flex flex-col items-start gap-3 rounded-xl border p-4 text-left transition-colors duration-150 ease-calm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600',
                active
                  ? 'border-emerald-700/40 bg-emerald-50/60 shadow-[inset_0_0_0_1px_rgb(4_120_87/0.25)]'
                  : 'border-stone-900/12 bg-white hover:border-stone-900/20 hover:bg-stone-50',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-8 w-8 items-center justify-center transition-colors duration-150 ease-calm',
                  active ? 'text-emerald-800' : 'text-stone-500 group-hover:text-stone-700',
                )}
              >
                <Icon strokeWidth={1.5} className="h-5 w-5" />
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'absolute right-4 top-4 flex h-4 w-4 items-center justify-center rounded-full border transition-colors duration-150 ease-calm',
                  active ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-stone-300 bg-white text-transparent',
                )}
              >
                <Check className="h-2.5 w-2.5" strokeWidth={3} />
              </span>
              <span>
                <span id={`${baseId}-${option.value}-title`} className="block text-sm font-medium text-stone-900">
                  {option.label}
                </span>
                <span id={`${baseId}-${option.value}-desc`} className="mt-0.5 block text-xs leading-snug text-stone-500">
                  {option.description}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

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
  const password = watch('password') ?? '';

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
    <div>
      <AuthHeader
        title="Create your account"
        description="Free for food donors and recipient organizations."
      />

      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-5">
        <RolePicker value={selectedRole} onChange={(role) => setValue('role', role)} />

        <FormAlert variant="error" message={serverError} />
        {registeredIdentifier && (
          <FormAlert
            variant="success"
            message={`Account created! A 6-digit OTP has been sent to ${registeredIdentifier}.`}
          />
        )}

        <FormTextField
          id="register-name"
          label={selectedRole === 'recipient' ? 'Organization / contact name' : 'Full name or business name'}
          placeholder="e.g. Green Kitchen or Asha Foundation"
          autoComplete="name"
          startIcon={<Building2 />}
          className={authInputClass}
          error={errors.name?.message}
          {...register('name')}
        />

        {selectedRole === 'donor' && (
          <FormSelectField
            id="register-donor-type"
            label="Donor type"
            className={cn(authInputClass, 'cursor-pointer')}
            options={DONOR_TYPES.map((t) => ({
              value: t,
              label: t.charAt(0).toUpperCase() + t.slice(1),
            }))}
            error={errors.donorType?.message}
            {...register('donorType')}
          />
        )}

        <div className="space-y-5">
          <FormTextField
            id="register-email"
            type="email"
            label="Email address"
            placeholder="name@organization.org"
            autoComplete="email"
            startIcon={<Mail />}
            className={authInputClass}
            error={errors.email?.message}
            {...register('email', { setValueAs: blankToUndefined })}
          />

          <FormTextField
            id="register-phone"
            type="tel"
            label="Phone Number (optional if email provided)"
            placeholder="+8801711000000"
            autoComplete="tel"
            startIcon={<Phone />}
            className={authInputClass}
            error={errors.phone?.message}
            {...register('phone', { setValueAs: blankToUndefined })}
          />
        </div>

        <div className="space-y-3">
          <PasswordField
            id="register-password"
            label="Password (minimum 8 characters)"
            placeholder="••••••••"
            autoComplete="new-password"
            startIcon={<Lock />}
            error={errors.password?.message}
            {...register('password')}
          />
          <PasswordStrengthMeter password={password} />
        </div>

        <div className="space-y-1">
          <label
            htmlFor="register-terms"
            className="flex cursor-pointer items-start gap-3 rounded-lg border border-stone-900/12 p-4 text-sm leading-6 text-stone-700 transition-colors duration-150 ease-calm has-[:checked]:border-emerald-700/30 has-[:checked]:bg-emerald-50/50"
          >
            <input
              id="register-terms"
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-stone-300 accent-emerald-600 focus:ring-emerald-600"
              {...register('termsAccepted')}
            />
            <span>
              I agree to the{' '}
              <Link href={ROUTES.PUBLIC.TERMS} className={authLinkClass}>
                Terms of use
              </Link>{' '}
              and{' '}
              <Link href={ROUTES.PUBLIC.PRIVACY} className={authLinkClass}>
                Privacy policy
              </Link>.
            </span>
          </label>
          {errors.termsAccepted && (
            <p role="alert" className="text-xs font-medium text-red-600">
              {errors.termsAccepted.message}
            </p>
          )}
        </div>

        <AuthSubmitButton
          loading={registerMutation.isPending}
          loadingLabel="Creating account..."
          disabled={isSubmitting || registerMutation.isPending}
        >
          Create account & send OTP
        </AuthSubmitButton>
      </form>

      <p className="mt-8 text-center text-sm text-stone-600">
        Already have an account?{' '}
        <Link href={ROUTES.LOGIN} className={authLinkClass}>
          Sign in
        </Link>
      </p>
    </div>
  );
}

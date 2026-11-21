'use client';

import { DONOR_TYPES } from '@shareplate/common';
import { registerSchema, type RegisterInput } from '@shareplate/validations';
import { Building2, Check, HandHeart, Lock, Mail, Phone, Store, UserPlus, type LucideIcon } from 'lucide-react';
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
  { value: 'recipient', label: 'Recipient Organization', description: 'Claim food for the people you serve', icon: HandHeart },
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
      <p id={`${baseId}-label`} className="text-sm font-medium text-slate-700">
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
                'group relative flex flex-col items-start gap-3 rounded-2xl border p-4 text-left transition duration-200 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-emerald-500/25',
                active
                  ? 'border-emerald-500 bg-emerald-50/70 shadow-md shadow-emerald-700/10'
                  : 'border-slate-200 bg-white hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md hover:shadow-slate-900/5',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-xl transition-colors duration-200',
                  active ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500 group-hover:text-slate-700',
                )}
              >
                <Icon className="h-5 w-5" />
              </span>
              <span
                aria-hidden="true"
                className={cn(
                  'absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border transition duration-200',
                  active ? 'scale-100 border-emerald-600 bg-emerald-600 text-white' : 'scale-90 border-slate-300 bg-white text-transparent',
                )}
              >
                <Check className="h-3 w-3" strokeWidth={3} />
              </span>
              <span>
                <span id={`${baseId}-${option.value}-title`} className="block text-sm font-semibold text-slate-900">
                  {option.label}
                </span>
                <span id={`${baseId}-${option.value}-desc`} className="mt-0.5 block text-xs leading-snug text-slate-500">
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
        icon={UserPlus}
        title="Create your account"
        description="Free for food donors and recipient organizations. It takes about a minute."
      />

      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="animate-pop-in space-y-5 [animation-delay:200ms]">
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
          label={selectedRole === 'recipient' ? 'Organization / Contact Name' : 'Full Name or Business Name'}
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
            label="Donor Type"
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
            label="Email Address"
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
            className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 text-sm text-slate-700 transition-colors has-[:checked]:border-emerald-300 has-[:checked]:bg-emerald-50/60"
          >
            <input
              id="register-terms"
              type="checkbox"
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-emerald-600 focus:ring-emerald-600"
              {...register('termsAccepted')}
            />
            <span>
              I agree to the{' '}
              <Link href={ROUTES.PUBLIC.TERMS} className={authLinkClass}>
                Terms of Use
              </Link>{' '}
              and{' '}
              <Link href={ROUTES.PUBLIC.PRIVACY} className={authLinkClass}>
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

        <AuthSubmitButton
          loading={registerMutation.isPending}
          loadingLabel="Creating account..."
          disabled={isSubmitting || registerMutation.isPending}
        >
          Create Account & Send OTP
        </AuthSubmitButton>
      </form>

      <p className="mt-8 text-center text-sm text-slate-600">
        Already have an account?{' '}
        <Link href={ROUTES.LOGIN} className={authLinkClass}>
          Sign In
        </Link>
      </p>
    </div>
  );
}

'use client';

import { ArrowRight, Eye, EyeOff, Loader2, type LucideIcon } from 'lucide-react';
import * as React from 'react';
import { FormTextField, type FormTextFieldProps } from '@/lib/components/common/form-text-field.component';
import { Button, type ButtonProps } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';

/** Taller, softer inputs used on every authentication screen. */
export const authInputClass =
  'h-12 rounded-xl border-slate-200 bg-slate-50/60 px-4 text-[15px] shadow-sm shadow-slate-900/[0.02] transition focus-visible:border-emerald-500 focus-visible:bg-white focus-visible:ring-4 focus-visible:ring-emerald-500/15 aria-[invalid=true]:border-red-300 aria-[invalid=true]:bg-red-50/40';

export const authLinkClass =
  'rounded font-semibold text-emerald-700 underline-offset-4 transition-colors hover:text-emerald-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600';

/** Icon badge, heading and lead text at the top of an auth screen. */
export function AuthHeader({
  icon: Icon,
  title,
  description,
}: {
  icon: LucideIcon;
  title: string;
  description?: React.ReactNode;
}) {
  return (
    <div className="mb-8">
      <span
        aria-hidden="true"
        className="animate-pop-in flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-600/25"
      >
        <Icon className="h-6 w-6" />
      </span>
      <h1 className="animate-pop-in mt-6 font-display text-3xl font-bold tracking-tight text-slate-900 [animation-delay:80ms] sm:text-[2rem]">
        {title}
      </h1>
      {description ? (
        <p className="animate-pop-in mt-2 text-[15px] leading-relaxed text-slate-600 [animation-delay:140ms]">{description}</p>
      ) : null}
    </div>
  );
}

/** Full-width primary action with a spinner while `loading`. */
export function AuthSubmitButton({
  loading,
  loadingLabel,
  children,
  className,
  ...props
}: ButtonProps & { loading?: boolean; loadingLabel: string }) {
  return (
    <Button
      type="submit"
      className={cn(
        'group h-12 w-full rounded-xl text-[15px] font-semibold shadow-lg shadow-emerald-700/20 transition duration-200 hover:-translate-y-0.5 hover:shadow-xl hover:shadow-emerald-700/25 active:translate-y-0',
        className,
      )}
      {...props}
    >
      {loading ? (
        <>
          <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
          {loadingLabel}
        </>
      ) : (
        <>
          {children}
          <ArrowRight aria-hidden="true" className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
        </>
      )}
    </Button>
  );
}

/** Outlined secondary action matching the auth inputs. */
export function AuthSecondaryButton({ className, ...props }: ButtonProps) {
  return (
    <Button
      variant="outline"
      className={cn(
        'h-12 w-full rounded-xl border-slate-200 text-[15px] font-semibold text-slate-700 shadow-sm transition duration-200 hover:border-slate-300 hover:bg-slate-50',
        className,
      )}
      {...props}
    />
  );
}

/** "or" separator between sign-in methods. */
export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="relative my-6 flex items-center gap-4 text-xs font-medium uppercase tracking-wider text-slate-400">
      <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-r from-transparent to-slate-200" />
      {label}
      <span aria-hidden="true" className="h-px flex-1 bg-gradient-to-l from-transparent to-slate-200" />
    </div>
  );
}

/**
 * Password input with a show/hide toggle. The toggle's name deliberately avoids the word
 * "password" so label lookups for the field itself stay unambiguous.
 */
export const PasswordField = React.forwardRef<HTMLInputElement, Omit<FormTextFieldProps, 'type'>>(
  ({ className, ...props }, ref) => {
    const [visible, setVisible] = React.useState(false);
    return (
      <FormTextField
        ref={ref}
        type={visible ? 'text' : 'password'}
        className={cn(authInputClass, className)}
        endAdornment={
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Hide characters' : 'Show characters'}
            aria-pressed={visible}
            aria-controls={props.id}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {visible ? <EyeOff aria-hidden="true" className="h-[18px] w-[18px]" /> : <Eye aria-hidden="true" className="h-[18px] w-[18px]" />}
          </button>
        }
        {...props}
      />
    );
  },
);
PasswordField.displayName = 'PasswordField';

const STRENGTH_LEVELS = [
  { label: 'Too short', bar: 'bg-red-400', text: 'text-red-700' },
  { label: 'Weak', bar: 'bg-orange-400', text: 'text-orange-700' },
  { label: 'Fair', bar: 'bg-amber-400', text: 'text-amber-700' },
  { label: 'Good', bar: 'bg-lime-500', text: 'text-lime-700' },
  { label: 'Strong', bar: 'bg-emerald-500', text: 'text-emerald-700' },
] as const;

/** 0 (under 8 characters) to 4: length plus a mix of cases, digits and symbols. */
export function passwordStrength(password: string): number {
  if (password.length < 8) return 0;
  const variety = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  const lengthBonus = password.length >= 12 ? 1 : 0;
  return Math.max(1, Math.min(4, variety - 1 + lengthBonus));
}

/** Four-segment meter under a new-password field; hidden until something is typed. */
export function PasswordStrengthMeter({ password }: { password: string }) {
  if (!password) return null;
  const score = passwordStrength(password);
  const level = STRENGTH_LEVELS[score]!;
  return (
    <div className="-mt-1 flex items-center gap-3">
      <div aria-hidden="true" className="grid flex-1 grid-cols-4 gap-1.5">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={cn(
              'h-1.5 rounded-full transition-colors duration-300',
              segment <= Math.max(score, 1) ? level.bar : 'bg-slate-200',
            )}
          />
        ))}
      </div>
      <p className={cn('w-16 text-right text-xs font-semibold', level.text)}>{level.label}</p>
    </div>
  );
}

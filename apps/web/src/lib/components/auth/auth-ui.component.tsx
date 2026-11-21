'use client';

import { Eye, EyeOff, Loader2 } from 'lucide-react';
import * as React from 'react';
import { FormTextField, type FormTextFieldProps } from '@/lib/components/common/form-text-field.component';
import { Button, type ButtonProps } from '@/lib/ui/button.ui';
import { cn } from '@/lib/utils/cn.utils';

/** Taller inputs used on every authentication screen. */
export const authInputClass =
  'h-12 rounded-lg border-stone-300 bg-white px-4 text-[15px] transition-colors duration-150 ease-calm focus-visible:border-emerald-600 focus-visible:ring-2 focus-visible:ring-emerald-600/25 aria-[invalid=true]:border-red-400';

export const authLinkClass =
  'rounded-sm font-medium text-stone-900 underline decoration-stone-900/25 underline-offset-4 transition-colors duration-150 ease-calm hover:decoration-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600';

/** Heading and lead text at the top of an auth screen. */
export function AuthHeader({ title, description }: { title: string; description?: React.ReactNode }) {
  return (
    <div className="mb-8">
      <h1 className="font-display text-3xl font-medium text-stone-900 sm:tracking-[-0.01em]">{title}</h1>
      {description ? <p className="mt-3 text-[15px] leading-6 text-stone-600">{description}</p> : null}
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
    <Button type="submit" size="lg" className={cn('w-full', className)} {...props}>
      {loading ? (
        <>
          <Loader2 aria-hidden="true" strokeWidth={1.5} className="h-4 w-4 animate-spin" />
          {loadingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/** Outlined secondary action matching the auth inputs. */
export function AuthSecondaryButton({ className, ...props }: ButtonProps) {
  return <Button variant="outline" size="lg" className={cn('w-full', className)} {...props} />;
}

/** "or" separator between sign-in methods. */
export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="my-6 flex items-center gap-4 text-[13px] text-stone-500">
      <span aria-hidden="true" className="h-px flex-1 bg-stone-900/8" />
      {label}
      <span aria-hidden="true" className="h-px flex-1 bg-stone-900/8" />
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
            className="flex h-9 w-9 items-center justify-center rounded-md text-stone-500 transition-colors duration-150 ease-calm hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600"
          >
            {visible ? (
              <EyeOff aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px]" />
            ) : (
              <Eye aria-hidden="true" strokeWidth={1.5} className="h-[18px] w-[18px]" />
            )}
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
              'h-1 rounded-full transition-colors duration-150 ease-calm',
              segment <= Math.max(score, 1) ? level.bar : 'bg-stone-200',
            )}
          />
        ))}
      </div>
      <p className={cn('w-16 text-right text-xs font-medium', level.text)}>{level.label}</p>
    </div>
  );
}

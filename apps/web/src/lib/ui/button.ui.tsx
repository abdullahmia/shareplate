import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

type ButtonVariant = 'default' | 'secondary' | 'outline' | 'destructive' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  default: 'bg-emerald-700 text-white hover:bg-emerald-800 focus-visible:ring-emerald-700',
  secondary: 'bg-stone-100 text-stone-900 hover:bg-stone-200 focus-visible:ring-emerald-700',
  outline:
    'border border-stone-900/12 bg-white text-stone-900 hover:border-stone-900/20 hover:bg-stone-50 focus-visible:ring-emerald-700',
  destructive: 'bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-600',
  ghost: 'text-stone-700 hover:bg-stone-100 hover:text-stone-900 focus-visible:ring-emerald-700',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-[13px]',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-5 text-[15px]',
};

/** Button styles for elements that are not `<Button>`, such as a `Link` that looks like one. */
export function buttonClassName({ variant = 'default', size = 'md' }: { variant?: ButtonVariant; size?: ButtonSize } = {}) {
  return cn(
    'inline-flex items-center justify-center gap-2 rounded-lg font-medium transition-[background-color,border-color,color,transform] duration-150 ease-calm active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
  );
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = 'default', size = 'md', type = 'button', ...props }, ref) => (
    <button ref={ref} type={type} className={cn(buttonClassName({ variant, size }), className)} {...props} />
  ),
);
Button.displayName = 'Button';

import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'default' | 'success' | 'warning' | 'danger' | 'neutral';
}

export function Badge({ className, variant = 'default', ...props }: BadgeProps) {
  const variantClasses: Record<NonNullable<BadgeProps['variant']>, string> = {
    default: 'bg-emerald-50 text-emerald-800 border-emerald-700/15',
    success: 'bg-green-50 text-green-800 border-green-700/15',
    warning: 'bg-amber-50 text-amber-900 border-amber-700/15',
    danger: 'bg-red-50 text-red-800 border-red-700/15',
    neutral: 'bg-stone-100 text-stone-700 border-stone-900/8',
  };

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-medium',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}

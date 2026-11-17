import * as React from 'react';
import { cn } from '@/lib/utils/cn.utils';

export interface FormAlertProps {
  variant?: 'error' | 'success' | 'info';
  message?: string | null;
}

/**
 * Plain-language inline status/error message next to the action that caused it (UI-4).
 */
export function FormAlert({ variant = 'error', message }: FormAlertProps) {
  if (!message) return null;

  const classes: Record<NonNullable<FormAlertProps['variant']>, string> = {
    error: 'border-red-200 bg-red-50 text-red-800',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    info: 'border-sky-200 bg-sky-50 text-sky-800',
  };

  return (
    <div
      role="alert"
      className={cn('rounded-lg border px-3 py-2.5 text-sm font-medium', classes[variant])}
    >
      {message}
    </div>
  );
}

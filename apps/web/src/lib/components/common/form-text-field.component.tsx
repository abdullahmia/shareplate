import * as React from 'react';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';
import { cn } from '@/lib/utils/cn.utils';

export interface FormTextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  /** Help text under the field, announced with it by screen readers. */
  hint?: string;
  /** Decorative icon inside the field, before the text. */
  startIcon?: React.ReactNode;
  /** Control inside the field, after the text (e.g. a show-password toggle). */
  endAdornment?: React.ReactNode;
  /** Extra content on the label row, aligned right (e.g. a "Forgot password?" link). */
  labelAction?: React.ReactNode;
}

export const FormTextField = React.forwardRef<HTMLInputElement, FormTextFieldProps>(
  ({ id, label, error, hint, required, startIcon, endAdornment, labelAction, className, ...props }, ref) => {
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

    const labelNode = (
      <Label htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-red-700">
            *
          </span>
        )}
      </Label>
    );

    const input = (
      <Input
        ref={ref}
        id={id}
        aria-invalid={Boolean(error)}
        required={required}
        className={cn(startIcon ? 'pl-11' : undefined, endAdornment ? 'pr-12' : undefined, className)}
        {...props}
        aria-describedby={describedBy}
      />
    );

    return (
      <div className="space-y-1.5">
        {labelAction ? (
          <div className="flex items-center justify-between gap-3">
            {labelNode}
            {labelAction}
          </div>
        ) : (
          labelNode
        )}
        {startIcon || endAdornment ? (
          <div className="group/field relative">
            {startIcon ? (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 flex w-11 items-center justify-center text-stone-400 transition-colors group-focus-within/field:text-emerald-600 [&>svg]:h-[18px] [&>svg]:w-[18px]"
              >
                {startIcon}
              </span>
            ) : null}
            {input}
            {endAdornment ? <span className="absolute inset-y-0 right-0 flex items-center pr-1.5">{endAdornment}</span> : null}
          </div>
        ) : (
          input
        )}
        {hint && (
          <p id={hintId} className="text-xs text-stone-600">
            {hint}
          </p>
        )}
        {error && (
          <p id={errorId} role="alert" className="text-xs font-medium text-red-700">
            {error}
          </p>
        )}
      </div>
    );
  },
);
FormTextField.displayName = 'FormTextField';

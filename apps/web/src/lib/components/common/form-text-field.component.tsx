import * as React from 'react';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';

export interface FormTextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
  /** Help text under the field, announced with it by screen readers. */
  hint?: string;
}

export const FormTextField = React.forwardRef<HTMLInputElement, FormTextFieldProps>(
  ({ id, label, error, hint, required, ...props }, ref) => {
    const hintId = hint ? `${id}-hint` : undefined;
    const errorId = error ? `${id}-error` : undefined;
    const describedBy = [props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

    return (
      <div className="space-y-1.5">
        <Label htmlFor={id}>
          {label}
          {required && (
            <span aria-hidden="true" className="ml-0.5 text-red-700">
              *
            </span>
          )}
        </Label>
        <Input
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          required={required}
          {...props}
          aria-describedby={describedBy}
        />
        {hint && (
          <p id={hintId} className="text-xs text-slate-600">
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

import * as React from 'react';
import { Label } from '@/lib/ui/label.ui';
import { Textarea } from '@/lib/ui/textarea.ui';

export interface FormTextareaFieldProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  error?: string;
  /** Help text under the field, announced with it by screen readers. */
  hint?: string;
}

export const FormTextareaField = React.forwardRef<HTMLTextAreaElement, FormTextareaFieldProps>(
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
        <Textarea
          ref={ref}
          id={id}
          aria-invalid={Boolean(error)}
          required={required}
          {...props}
          aria-describedby={describedBy}
        />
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
FormTextareaField.displayName = 'FormTextareaField';

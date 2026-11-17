import * as React from 'react';
import { Label } from '@/lib/ui/label.ui';
import { Textarea } from '@/lib/ui/textarea.ui';

export interface FormTextareaFieldProps
  extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label: string;
  error?: string;
}

export const FormTextareaField = React.forwardRef<HTMLTextAreaElement, FormTextareaFieldProps>(
  ({ id, label, error, ...props }, ref) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Textarea ref={ref} id={id} aria-invalid={Boolean(error)} {...props} />
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  ),
);
FormTextareaField.displayName = 'FormTextareaField';

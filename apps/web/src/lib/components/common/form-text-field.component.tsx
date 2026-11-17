import * as React from 'react';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';

export interface FormTextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  error?: string;
}

export const FormTextField = React.forwardRef<HTMLInputElement, FormTextFieldProps>(
  ({ id, label, error, ...props }, ref) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input ref={ref} id={id} aria-invalid={Boolean(error)} {...props} />
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  ),
);
FormTextField.displayName = 'FormTextField';

import * as React from 'react';
import { Label } from '@/lib/ui/label.ui';
import { Select } from '@/lib/ui/select.ui';

export interface FormSelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  options: { value: string; label: string }[];
  error?: string;
}

export const FormSelectField = React.forwardRef<HTMLSelectElement, FormSelectFieldProps>(
  ({ id, label, options, error, ...props }, ref) => (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Select ref={ref} id={id} aria-invalid={Boolean(error)} {...props}>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </Select>
      {error && (
        <p role="alert" className="text-xs font-medium text-red-600">
          {error}
        </p>
      )}
    </div>
  ),
);
FormSelectField.displayName = 'FormSelectField';

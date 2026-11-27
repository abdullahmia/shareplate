'use client';

import * as React from 'react';
import { type Control, type FieldPath, type FieldValues, useController } from 'react-hook-form';
import { COUNTRY_DIAL_CODES } from '@/lib/constants/country-codes.constants';
import { Input } from '@/lib/ui/input.ui';
import { Label } from '@/lib/ui/label.ui';
import { Select } from '@/lib/ui/select.ui';
import { cn } from '@/lib/utils/cn.utils';
import {
  countryFlag,
  findCountry,
  formatPhone,
  normalizeNationalNumber,
  parsePhone,
} from '@/lib/utils/phone.utils';

export interface FormPhoneFieldProps<TFieldValues extends FieldValues> {
  control: Control<TFieldValues>;
  name: FieldPath<TFieldValues>;
  id: string;
  label: string;
  error?: string;
  hint?: string;
  required?: boolean;
  placeholder?: string;
  /** Applied to both the country picker and the number input. */
  className?: string;
}

/**
 * Phone number with a country code picker (Bangladesh by default). Stores the number in
 * international format, e.g. `+8801711000000`. A leading `0` is dropped (`01711…` → `+880 1711…`),
 * and a pasted international number selects its country.
 */
export function FormPhoneField<TFieldValues extends FieldValues>({
  control,
  name,
  id,
  label,
  error,
  hint,
  required,
  placeholder = '1711 000000',
  className,
}: FormPhoneFieldProps<TFieldValues>) {
  const { field } = useController({ control, name });
  const value = (field.value as string | undefined) ?? '';
  const [countryIso, setCountryIso] = React.useState(() => parsePhone(value).country.iso);

  // The form owns the value (it may be reset from loaded data), so derive the parts from it
  const parsed = parsePhone(value, countryIso);
  const country = value ? parsed.country : findCountry(countryIso);

  const emit = (iso: string, nationalNumber: string) => {
    setCountryIso(iso);
    // An empty number is stored as '': required schemas reject it, optional ones treat it as unset
    field.onChange(formatPhone(findCountry(iso), nationalNumber));
  };

  const onNumberChange = (raw: string) => {
    // A pasted or typed international number picks its own country
    if (raw.trim().startsWith('+')) {
      const fromPaste = parsePhone(raw, country.iso);
      emit(fromPaste.country.iso, fromPaste.nationalNumber);
      return;
    }
    emit(country.iso, normalizeNationalNumber(raw, country));
  };

  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined;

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
      <div className="flex gap-2">
        <Select
          aria-label="Country code"
          value={country.iso}
          onChange={(e) => emit(e.target.value, parsed.nationalNumber)}
          onBlur={field.onBlur}
          className={cn(className, 'w-[6.75rem] shrink-0 cursor-pointer px-2')}
        >
          {COUNTRY_DIAL_CODES.map((c) => (
            <option key={c.iso} value={c.iso} label={`${countryFlag(c.iso)} +${c.dialCode}`}>
              {`${countryFlag(c.iso)} +${c.dialCode} ${c.name}`}
            </option>
          ))}
        </Select>
        <Input
          ref={field.ref}
          id={id}
          name={field.name}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder={placeholder}
          value={parsed.nationalNumber}
          onChange={(e) => onNumberChange(e.target.value)}
          onBlur={field.onBlur}
          required={required}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
          className={cn('min-w-0 flex-1', className)}
        />
      </div>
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
}

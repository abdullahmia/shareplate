'use client';

import type { ReferenceDataType } from '@shareplate/common';
import { REFERENCE_DATA_SCHEMAS } from '@shareplate/validations';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { FormTextField } from '@/lib/components/common/form-text-field.component';
import { REFERENCE_TYPE_META } from '@/lib/constants/admin.constants';
import { ApiClientError } from '@/lib/config/api-error.config';
import { useSaveReferenceItem } from '@/lib/services/admin/use-admin.service';
import type { AdminReferenceItem } from '@/lib/types/admin.types';
import { Button } from '@/lib/ui/button.ui';
import { Dialog } from '@/lib/ui/dialog.ui';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

type Field = {
  name: string;
  label: string;
  type?: 'text' | 'number';
  step?: string;
  hint?: string;
  optional?: boolean;
};

/** The form fields of each list, in order (FR-57). */
const FIELDS: Record<ReferenceDataType, Field[]> = {
  categories: [
    { name: 'nameEn', label: 'Name (English)' },
    { name: 'nameBn', label: 'Name (Bangla)' },
    { name: 'slug', label: 'Slug', hint: 'Lowercase letters, numbers and hyphens; used in links and filters' },
    { name: 'icon', label: 'Icon name', optional: true, hint: 'Optional, e.g. "soup"' },
    { name: 'sortOrder', label: 'Sort order', type: 'number', step: '1', hint: 'Lower numbers come first' },
  ],
  allergens: [
    { name: 'nameEn', label: 'Name (English)' },
    { name: 'nameBn', label: 'Name (Bangla)' },
    { name: 'slug', label: 'Slug', hint: 'Lowercase letters, numbers and hyphens' },
  ],
  units: [
    { name: 'nameEn', label: 'Name (English)' },
    { name: 'nameBn', label: 'Name (Bangla)' },
    { name: 'code', label: 'Code', hint: 'Short and unique, e.g. "trays"' },
    { name: 'mealsPerUnit', label: 'Meals per unit', type: 'number', step: '0.0001' },
    { name: 'kgPerUnit', label: 'Kilograms per unit', type: 'number', step: '0.0001' },
  ],
  areas: [
    { name: 'nameEn', label: 'Name (English)' },
    { name: 'nameBn', label: 'Name (Bangla)' },
    { name: 'slug', label: 'Slug', hint: 'Lowercase letters, numbers and hyphens' },
    { name: 'city', label: 'City' },
    { name: 'lat', label: 'Centre latitude', type: 'number', step: '0.0001' },
    { name: 'lng', label: 'Centre longitude', type: 'number', step: '0.0001' },
  ],
};

const DEFAULTS: Record<ReferenceDataType, Record<string, string>> = {
  categories: { nameEn: '', nameBn: '', slug: '', icon: '', sortOrder: '0' },
  allergens: { nameEn: '', nameBn: '', slug: '' },
  units: { nameEn: '', nameBn: '', code: '', mealsPerUnit: '', kgPerUnit: '' },
  areas: { nameEn: '', nameBn: '', slug: '', city: 'Dhaka', lat: '', lng: '' },
};

const NUMBER_FIELDS = new Set(['sortOrder', 'mealsPerUnit', 'kgPerUnit', 'lat', 'lng']);

const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function toFormValues(type: ReferenceDataType, item?: AdminReferenceItem): Record<string, string> {
  if (!item) return { ...DEFAULTS[type] };
  const record = item as unknown as Record<string, unknown>;
  return Object.fromEntries(
    Object.keys(DEFAULTS[type]).map((key) => [key, record[key] === null || record[key] === undefined ? '' : String(record[key])]),
  );
}

export interface ReferenceItemDialogProps {
  type: ReferenceDataType;
  /** The item to edit; omit to add a new one. */
  item?: AdminReferenceItem;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Add or edit one reference item with bilingual names (FR-57, NFR-19). Only changed fields
 * are sent, so the audit entry shows exactly what changed.
 */
export function ReferenceItemDialog({ type, item, open, onOpenChange }: ReferenceItemDialogProps) {
  const save = useSaveReferenceItem();
  const initial = React.useMemo(() => toFormValues(type, item), [type, item]);
  const [values, setValues] = React.useState(initial);
  const [isActive, setIsActive] = React.useState(item?.isActive ?? true);
  const [slugTouched, setSlugTouched] = React.useState(Boolean(item));
  const [errors, setErrors] = React.useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const meta = REFERENCE_TYPE_META[type];
  const keyField = type === 'units' ? 'code' : 'slug';

  React.useEffect(() => {
    if (open) {
      setValues(initial);
      setIsActive(item?.isActive ?? true);
      setSlugTouched(Boolean(item));
      setErrors({});
      setFormError(null);
    }
  }, [open, initial, item]);

  const setField = (name: string, value: string) => {
    setValues((current) => {
      const next = { ...current, [name]: value };
      if (name === 'nameEn' && !slugTouched) next[keyField] = slugify(value).slice(0, type === 'units' ? 20 : 60);
      return next;
    });
    if (name === keyField) setSlugTouched(true);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const body: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(values)) {
      if (item && value === initial[key]) continue;
      if (key === 'icon' && value === '') {
        if (item) body.icon = null;
        continue;
      }
      body[key] = NUMBER_FIELDS.has(key) ? (value === '' ? undefined : Number(value)) : value;
    }
    if (!item || isActive !== item.isActive) body.isActive = isActive;

    if (item && Object.keys(body).length === 0) {
      setFormError('Nothing has changed.');
      return;
    }

    const schema = item ? REFERENCE_DATA_SCHEMAS[type].update : REFERENCE_DATA_SCHEMAS[type].create;
    const parsed = schema.safeParse(body);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors as Record<string, string[] | undefined>;
      setErrors(Object.fromEntries(Object.entries(fieldErrors).map(([key, list]) => [key, list?.[0]])));
      return;
    }
    setErrors({});

    try {
      await save.mutateAsync({ type, id: item?.id, body: parsed.data as Record<string, unknown> });
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiClientError && error.details && typeof error.details === 'object') {
        const details = error.details as Record<string, string[]>;
        setErrors(Object.fromEntries(Object.entries(details).map(([key, list]) => [key, list?.[0]])));
      }
      setFormError(extractFormErrorMessage(error, `Could not save the ${meta.singular}`));
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title={item ? `Edit ${meta.singular}` : `Add ${meta.singular}`}
      description={
        type === 'units'
          ? 'New conversion rates apply to handovers confirmed after saving. Impact already recorded does not change.'
          : 'Changes are live at once for donors and recipients.'
      }
    >
      <form className="space-y-4" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <FormAlert variant="error" message={formError} />
        {item && item.usageCount > 0 && (
          <FormAlert
            variant="info"
            message={`Used by ${item.usageCount} listing${item.usageCount === 1 ? '' : 's'}. Deactivating hides it from new listings; existing ones keep it.`}
          />
        )}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {FIELDS[type].map((field) => (
            <div key={field.name} className={field.name === 'nameEn' || field.name === 'nameBn' ? '' : undefined}>
              <FormTextField
                id={`refdata-${field.name}`}
                label={field.optional ? `${field.label} (optional)` : field.label}
                type={field.type ?? 'text'}
                step={field.step}
                inputMode={field.type === 'number' ? 'decimal' : undefined}
                lang={field.name === 'nameBn' ? 'bn' : undefined}
                value={values[field.name] ?? ''}
                error={errors[field.name]}
                onChange={(e) => setField(field.name, e.target.value)}
              />
              {field.hint && !errors[field.name] && <p className="mt-1 text-xs text-slate-500">{field.hint}</p>}
            </div>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-700">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Active (offered to donors and in filters)
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" disabled={save.isPending}>
            {save.isPending ? 'Saving...' : item ? 'Save Changes' : `Add ${meta.singular}`}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

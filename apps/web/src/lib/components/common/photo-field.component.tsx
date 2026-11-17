import * as React from 'react';
import { Label } from '@/lib/ui/label.ui';

export function PhotoField({
  id,
  label,
  maxPhotos = 5,
}: {
  id: string;
  label: string;
  maxPhotos?: number;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>
        {label} (up to {maxPhotos}, max 5 MB each)
      </Label>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="block w-full rounded-lg border border-slate-300 p-2 text-sm text-slate-700"
      />
    </div>
  );
}

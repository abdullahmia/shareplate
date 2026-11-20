'use client';

import { MAX_LISTING_PHOTOS } from '@shareplate/common';
import { Camera, ImagePlus, X } from 'lucide-react';
import * as React from 'react';
import { FormAlert } from '@/lib/components/common/form-alert.component';
import { useUploadListingPhotos } from '@/lib/services/listings/use-upload-listing-photos.service';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';

export interface ListingPhotoUploaderProps {
  value: string[];
  onChange: (urls: string[]) => void;
  onBusyChange?: (busy: boolean) => void;
}

/**
 * Up to 5 listing photos from the camera or gallery (FR-14). Photos upload as soon as they
 * are picked, so publishing does not wait on them; the server strips location metadata.
 */
export function ListingPhotoUploader({ value, onChange, onBusyChange }: ListingPhotoUploaderProps) {
  const upload = useUploadListingPhotos();
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const remaining = MAX_LISTING_PHOTOS - value.length;

  React.useEffect(() => {
    onBusyChange?.(upload.isPending);
  }, [upload.isPending, onBusyChange]);

  const handleFiles = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = '';
    if (files.length === 0) return;
    setErrorMsg(
      files.length > remaining
        ? `Only ${MAX_LISTING_PHOTOS} photos are allowed; the first ${remaining} were added.`
        : null,
    );
    const selected = files.slice(0, remaining);
    if (selected.length === 0) return;
    try {
      const result = await upload.mutateAsync(selected);
      onChange([...value, ...result.photos.map((photo) => photo.url)]);
    } catch (err) {
      setErrorMsg(extractFormErrorMessage(err, 'Photo upload failed'));
    }
  };

  const disabled = remaining <= 0 || upload.isPending;
  const buttonClass =
    'inline-flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 hover:bg-slate-50 has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-emerald-600';

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-slate-800">
        Photos (optional, up to {MAX_LISTING_PHOTOS}, max 5 MB each)
      </p>
      <div className="flex flex-wrap gap-2">
        <label htmlFor="listing-photos-camera" className={buttonClass}>
          <Camera className="h-4 w-4" aria-hidden="true" />
          Take photo
          <input
            id="listing-photos-camera"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            capture="environment"
            disabled={disabled}
            onChange={(e) => void handleFiles(e)}
            className="sr-only"
          />
        </label>
        <label htmlFor="listing-photos-gallery" className={buttonClass}>
          <ImagePlus className="h-4 w-4" aria-hidden="true" />
          Choose from gallery
          <input
            id="listing-photos-gallery"
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            disabled={disabled}
            onChange={(e) => void handleFiles(e)}
            className="sr-only"
          />
        </label>
      </div>
      {upload.isPending && (
        <p role="status" className="text-xs text-slate-600">
          Uploading photos...
        </p>
      )}
      <FormAlert variant="error" message={errorMsg} />
      {value.length > 0 && (
        <ul aria-label="Uploaded photos" className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {value.map((url, idx) => (
            <li key={url} className="relative aspect-square overflow-hidden rounded-lg border">
              {/* eslint-disable-next-line @next/next/no-img-element -- storage URLs, sizes vary */}
              <img src={url} alt={`Listing photo ${idx + 1}`} className="h-full w-full object-cover" />
              <button
                type="button"
                aria-label={`Remove photo ${idx + 1}`}
                onClick={() => onChange(value.filter((photo) => photo !== url))}
                className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white hover:bg-black/80"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

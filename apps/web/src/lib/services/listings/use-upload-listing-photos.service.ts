'use client';

import { validateUploadedFile } from '@shareplate/common';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import type { UploadedListingPhoto } from '@/lib/types/listings.types';

/**
 * Uploads listing photos (JPG/PNG/WEBP <= 5 MB each, FR-14, NFR-10). Type and size are
 * pre-checked here for instant feedback; the API re-validates the bytes and strips metadata.
 */
export function uploadListingPhotos(files: File[]): Promise<{ photos: UploadedListingPhoto[] }> {
  for (const file of files) {
    const check = validateUploadedFile({ mimeType: file.type, sizeBytes: file.size }, 'image');
    if (!check.valid) {
      return Promise.reject(new Error(`${file.name}: ${check.message}`));
    }
  }

  const formData = new FormData();
  for (const file of files) formData.append('files', file);
  return apiRequest(ENDPOINTS.LISTINGS.PHOTOS, { method: 'POST', body: formData });
}

export function useUploadListingPhotos() {
  return useMutation({ mutationFn: uploadListingPhotos });
}

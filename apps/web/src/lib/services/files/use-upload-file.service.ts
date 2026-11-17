'use client';

import { validateUploadedFile } from '@shareplate/common';
import { useMutation } from '@tanstack/react-query';

export function useUploadFile(kind: 'image' | 'document') {
  return useMutation({
    mutationFn: async (file: File) => {
      const check = validateUploadedFile({ mimeType: file.type, sizeBytes: file.size }, kind);
      if (!check.valid) {
        throw new Error(check.message);
      }
      return {
        fileName: file.name,
        mimeType: file.type,
        sizeBytes: file.size,
      };
    },
  });
}

'use client';

import { type OrganizationDocumentType, validateUploadedFile } from '@shareplate/common';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { OrganizationDocument } from '@/lib/types/organizations.types';

export interface UploadOrganizationDocumentVariables {
  organizationId: string;
  documentType: OrganizationDocumentType;
  file: File;
}

/**
 * Uploads a verification document (PDF/JPG/PNG <= 10 MB) to the private bucket (FR-09, NFR-10).
 * The type and size are pre-checked here for instant feedback; the API re-validates the bytes.
 */
export function uploadOrganizationDocument({
  organizationId,
  documentType,
  file,
}: UploadOrganizationDocumentVariables): Promise<OrganizationDocument> {
  const check = validateUploadedFile({ mimeType: file.type, sizeBytes: file.size }, 'document');
  if (!check.valid) {
    return Promise.reject(new Error(check.message));
  }

  const formData = new FormData();
  formData.append('documentType', documentType);
  formData.append('file', file);

  return apiRequest<OrganizationDocument>(ENDPOINTS.ORGANIZATIONS.DOCUMENTS(organizationId), {
    method: 'POST',
    body: formData,
  });
}

export function useUploadOrganizationDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: uploadOrganizationDocument,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MY_ORGANIZATION });
    },
  });
}

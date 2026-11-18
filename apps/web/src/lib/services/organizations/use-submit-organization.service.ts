'use client';

import type { OrganizationDocumentType } from '@shareplate/common';
import type { CreateOrganizationInput } from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { MyOrganization } from '@/lib/types/organizations.types';
import { extractFormErrorMessage } from '@/lib/utils/form-errors.utils';
import { uploadOrganizationDocument } from './use-upload-organization-document.service';

export interface SubmitOrganizationVariables {
  details: CreateOrganizationInput;
  documents: { documentType: OrganizationDocumentType; file: File }[];
}

export interface SubmitOrganizationResult {
  organization: MyOrganization;
  failedUploads: { fileName: string; message: string }[];
}

/**
 * Onboarding submission (FR-09): creates the organization, then uploads each document.
 * The organization query is refreshed only once everything has settled, so the wizard
 * stays on screen until the whole submission completes.
 */
export function useSubmitOrganization() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      details,
      documents,
    }: SubmitOrganizationVariables): Promise<SubmitOrganizationResult> => {
      const organization = await apiRequest<MyOrganization>(ENDPOINTS.ORGANIZATIONS.BASE, {
        method: 'POST',
        body: details,
      });

      const failedUploads: SubmitOrganizationResult['failedUploads'] = [];
      for (const doc of documents) {
        try {
          await uploadOrganizationDocument({ organizationId: organization.id, ...doc });
        } catch (err) {
          failedUploads.push({
            fileName: doc.file.name,
            message: extractFormErrorMessage(err, 'Upload failed'),
          });
        }
      }

      return { organization, failedUploads };
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.MY_ORGANIZATION });
    },
  });
}

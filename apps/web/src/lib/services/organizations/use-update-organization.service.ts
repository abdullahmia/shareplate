'use client';

import type { UpdateOrganizationInput } from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { MyOrganization } from '@/lib/types/organizations.types';

/**
 * Updates organization details and resubmits it for review (FR-09).
 */
export function useUpdateOrganization(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: UpdateOrganizationInput) =>
      apiRequest<MyOrganization>(ENDPOINTS.ORGANIZATIONS.BY_ID(organizationId), {
        method: 'PATCH',
        body,
      }),
    onSuccess: (organization) => {
      queryClient.setQueryData(QUERY_KEYS.MY_ORGANIZATION, organization);
    },
  });
}

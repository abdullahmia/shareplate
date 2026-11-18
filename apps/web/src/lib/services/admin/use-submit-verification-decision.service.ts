'use client';

import type { AdminVerificationDecisionInput } from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { Organization } from '@/lib/types/organizations.types';

export function useSubmitVerificationDecision(organizationId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: AdminVerificationDecisionInput) =>
      apiRequest<Organization>(ENDPOINTS.ADMIN.VERIFICATION_DECISION(organizationId), {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ADMIN_VERIFICATIONS });
    },
  });
}

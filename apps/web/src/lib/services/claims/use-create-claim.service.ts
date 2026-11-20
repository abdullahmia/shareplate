'use client';

import type { CreateClaimInput } from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { Claim } from '@/lib/types/claims.types';

/** Submit a claim for part or all of a listing (FR-24). */
export function useCreateClaim() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: CreateClaimInput) =>
      apiRequest<Claim>(ENDPOINTS.CLAIMS.BASE, {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CLAIMS });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.LISTINGS });
    },
  });
}

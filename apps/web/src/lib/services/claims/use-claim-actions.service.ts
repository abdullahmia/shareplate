'use client';

import type { CancelOrDeclineClaimInput } from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { Claim } from '@/lib/types/claims.types';

function useClaimMutation<TVariables>(request: (variables: TVariables) => Promise<Claim>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: () => {
      // Claims change listing quantities too
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.CLAIMS });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.LISTINGS });
    },
  });
}

/** Accept a pending claim (FR-25, FR-26). */
export function useAcceptClaim() {
  return useClaimMutation((claimId: string) =>
    apiRequest<Claim>(ENDPOINTS.CLAIMS.ACCEPT(claimId), { method: 'POST' }),
  );
}

/** Decline a pending claim with an optional reason (FR-25). */
export function useDeclineClaim() {
  return useClaimMutation(({ id, body }: { id: string; body: CancelOrDeclineClaimInput }) =>
    apiRequest<Claim>(ENDPOINTS.CLAIMS.DECLINE(id), { method: 'POST', body }),
  );
}

/** Cancel a claim before pickup; an accepted claim releases its quantity (FR-27). */
export function useCancelClaim() {
  return useClaimMutation(({ id, body }: { id: string; body: CancelOrDeclineClaimInput }) =>
    apiRequest<Claim>(ENDPOINTS.CLAIMS.CANCEL(id), { method: 'POST', body }),
  );
}

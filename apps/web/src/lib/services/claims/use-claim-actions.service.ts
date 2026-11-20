'use client';

import type {
  CancelOrDeclineClaimInput,
  ConfirmHandoverInput,
  CreateRatingInput,
  UpdatePickupArrangementInput,
} from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { Claim, Rating } from '@/lib/types/claims.types';

function useClaimMutation<TVariables, TResult = Claim>(
  request: (variables: TVariables) => Promise<TResult>,
) {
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

/** Name the collector and pickup time of an open claim (FR-29). */
export function useUpdatePickupArrangement() {
  return useClaimMutation(({ id, body }: { id: string; body: UpdatePickupArrangementInput }) =>
    apiRequest<Claim>(ENDPOINTS.CLAIMS.PICKUP_ARRANGEMENT(id), { method: 'PATCH', body }),
  );
}

/** The Donor enters the collector's handover code to close the claim (FR-34). */
export function useConfirmHandover() {
  return useClaimMutation(({ id, body }: { id: string; body: ConfirmHandoverInput }) =>
    apiRequest<Claim>(ENDPOINTS.CLAIMS.CONFIRM_HANDOVER(id), { method: 'POST', body }),
  );
}

/** Rate the other party of a closed handover (FR-43). */
export function useCreateRating() {
  return useClaimMutation<{ id: string; body: CreateRatingInput }, Rating>(({ id, body }) =>
    apiRequest<Rating>(ENDPOINTS.CLAIMS.RATINGS(id), { method: 'POST', body }),
  );
}

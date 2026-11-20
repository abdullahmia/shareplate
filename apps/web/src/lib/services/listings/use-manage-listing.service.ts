'use client';

import type { CancelListingInput, UpdateListingInput } from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { ListingDetail } from '@/lib/types/listings.types';

function useListingMutation<TVariables>(
  request: (variables: TVariables) => Promise<ListingDetail>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (listing) => {
      queryClient.setQueryData(QUERY_KEYS.LISTING_DETAIL(listing.id), listing);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.LISTINGS });
    },
  });
}

/** Edit a listing that has not been picked up (FR-18). */
export function useUpdateListing() {
  return useListingMutation(({ id, body }: { id: string; body: UpdateListingInput }) =>
    apiRequest<ListingDetail>(ENDPOINTS.LISTINGS.BY_ID(id), { method: 'PATCH', body }),
  );
}

/** Toggle between listed and paused (FR-18). */
export function useTogglePauseListing() {
  return useListingMutation((id: string) =>
    apiRequest<ListingDetail>(ENDPOINTS.LISTINGS.PAUSE(id), { method: 'POST' }),
  );
}

/** Cancel an uncollected listing; Recipients with open claims are notified (FR-18). */
export function useCancelListing() {
  return useListingMutation(({ id, body }: { id: string; body: CancelListingInput }) =>
    apiRequest<ListingDetail>(ENDPOINTS.LISTINGS.CANCEL(id), { method: 'POST', body }),
  );
}

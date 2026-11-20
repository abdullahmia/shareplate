'use client';

import type { CreateListingInput } from '@shareplate/validations';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { ListingDetail } from '@/lib/types/listings.types';

export function useCreateListing() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (body: CreateListingInput) =>
      apiRequest<ListingDetail>(ENDPOINTS.LISTINGS.BASE, {
        method: 'POST',
        body,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.LISTINGS });
    },
  });
}

'use client';

import type { MyListingTab } from '@shareplate/common';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { MyListingsResponse } from '@/lib/types/listings.types';

export interface MyListingsParams {
  tab: MyListingTab;
  page?: number;
  limit?: number;
}

/** The Donor's listings for one tab, with counts for every tab (UI-2, FR-18). */
export function useGetMyListings({ tab, page = 1, limit = 20 }: MyListingsParams) {
  const params = { tab, page, limit };
  return useQuery({
    queryKey: QUERY_KEYS.MY_LISTINGS(params),
    queryFn: () =>
      apiRequest<MyListingsResponse>(
        `${ENDPOINTS.LISTINGS.MY}?${new URLSearchParams({
          tab,
          page: String(page),
          limit: String(limit),
        })}`,
      ),
    placeholderData: keepPreviousData,
  });
}

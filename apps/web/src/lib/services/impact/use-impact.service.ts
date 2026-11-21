'use client';

import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { apiDownload, apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type { ImpactFilters, MyImpact, PublicImpactStats } from '@/lib/types/impact.types';

const PUBLIC_IMPACT_STALE_MS = 5 * 60_000;

function toQueryString(params: Record<string, string | number | undefined>) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') search.set(key, String(value));
  }
  const query = search.toString();
  return query ? `?${query}` : '';
}

/**
 * Platform-wide totals for the home page (FR-52); the API caches them for five minutes.
 * `initialData` is what the server rendered the page with, so the numbers show at once.
 */
export function useGetPublicImpact(initialData?: PublicImpactStats | null) {
  return useQuery({
    queryKey: QUERY_KEYS.PUBLIC_IMPACT,
    queryFn: () => apiRequest<PublicImpactStats>(ENDPOINTS.IMPACT.PUBLIC),
    staleTime: PUBLIC_IMPACT_STALE_MS,
    initialData: initialData ?? undefined,
  });
}

/** The signed-in Donor's or Recipient's totals, monthly chart and handover history (FR-49). */
export function useGetMyImpact(filters: ImpactFilters, enabled = true) {
  return useQuery({
    queryKey: QUERY_KEYS.MY_IMPACT({ ...filters }),
    queryFn: () => apiRequest<MyImpact>(`${ENDPOINTS.IMPACT.ME}${toQueryString({ ...filters })}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Saves a Blob as a file through a temporary link. */
function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke after the browser has started the download
  setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

/** Downloads the Donor's donation summary PDF for an inclusive date range (FR-51). */
export function useDownloadDonationSummary() {
  return useMutation({
    mutationFn: async ({ from, to }: { from: string; to: string }) => {
      const blob = await apiDownload(`${ENDPOINTS.IMPACT.RECEIPT}${toQueryString({ from, to })}`);
      saveBlob(blob, `shareplate-donation-summary-${from}-to-${to}.pdf`);
    },
  });
}

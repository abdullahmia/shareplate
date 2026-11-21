'use client';

import type { ReferenceDataType } from '@shareplate/common';
import type { AdminSuspendUserInput } from '@shareplate/validations';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type {
  AdminAnalytics,
  AdminListing,
  AdminListingFilters,
  AdminReferenceData,
  AdminReferenceItem,
  AdminUser,
  AdminUserDetail,
  AdminUserFilters,
  AnalyticsFilters,
  AuditLogEntry,
  AuditLogFilters,
  Paginated,
} from '@/lib/types/admin.types';

/** Query string from the defined, non-empty values only. */
function toQuery(params: object): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value));
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

/** Listings, claims, completion rate, time-to-claim and active users (FR-55). */
export function useGetAdminAnalytics(filters: AnalyticsFilters, enabled = true) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_ANALYTICS({ ...filters }),
    queryFn: () => apiRequest<AdminAnalytics>(`${ENDPOINTS.ADMIN.ANALYTICS}${toQuery(filters)}`),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** The user directory (FR-53). */
export function useGetAdminUsers(filters: AdminUserFilters) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_USER_LIST({ ...filters }),
    queryFn: () => apiRequest<Paginated<AdminUser>>(`${ENDPOINTS.ADMIN.USERS}${toQuery(filters)}`),
    placeholderData: keepPreviousData,
  });
}

export function useGetAdminUser(userId: string | null) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_USER_DETAIL(userId ?? ''),
    queryFn: () => apiRequest<AdminUserDetail>(ENDPOINTS.ADMIN.USER_DETAIL(userId!)),
    enabled: Boolean(userId),
  });
}

/** After a moderation action: refresh the user and everything their status touches. */
function useAdminUserMutation<TVariables>(request: (variables: TVariables) => Promise<AdminUserDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (user) => {
      queryClient.setQueryData(QUERY_KEYS.ADMIN_USER_DETAIL(user.id), user);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ADMIN });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.LISTINGS });
    },
  });
}

export function useSuspendUser() {
  return useAdminUserMutation(({ id, body }: { id: string; body: AdminSuspendUserInput }) =>
    apiRequest<AdminUserDetail>(ENDPOINTS.ADMIN.USER_SUSPEND(id), { method: 'POST', body }),
  );
}

export function useReactivateUser() {
  return useAdminUserMutation(({ id, reason }: { id: string; reason: string }) =>
    apiRequest<AdminUserDetail>(ENDPOINTS.ADMIN.USER_REACTIVATE(id), {
      method: 'POST',
      body: { reason },
    }),
  );
}

/** Every listing, any status and area (FR-54). */
export function useGetAdminListings(filters: AdminListingFilters) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_LISTINGS({ ...filters }),
    queryFn: () =>
      apiRequest<Paginated<AdminListing>>(`${ENDPOINTS.ADMIN.LISTINGS}${toQuery(filters)}`),
    placeholderData: keepPreviousData,
  });
}

/** Removes a listing with a reason the Donor sees (FR-54). */
export function useRemoveListing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      apiRequest(ENDPOINTS.ADMIN.LISTING_BY_ID(id), { method: 'DELETE', body: { reason } }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ADMIN });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.LISTINGS });
    },
  });
}

/** The audit trail (FR-56). */
export function useGetAuditLogs(filters: AuditLogFilters) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_AUDIT_LOGS({ ...filters }),
    queryFn: () =>
      apiRequest<Paginated<AuditLogEntry>>(`${ENDPOINTS.ADMIN.AUDIT_LOGS}${toQuery(filters)}`),
    placeholderData: keepPreviousData,
  });
}

/** All reference lists with inactive items and usage counts (FR-57). */
export function useGetAdminReferenceData() {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_REFERENCE_DATA,
    queryFn: () => apiRequest<AdminReferenceData>(ENDPOINTS.ADMIN.REFERENCE_DATA),
  });
}

/**
 * Creates (no `id`) or updates a reference item. The public lists used by the listing
 * wizard and filters are refreshed too, so the change shows without a deploy (NFR-19).
 */
export function useSaveReferenceItem() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ type, id, body }: { type: ReferenceDataType; id?: string; body: Record<string, unknown> }) =>
      apiRequest<AdminReferenceItem>(
        id ? ENDPOINTS.ADMIN.REFERENCE_DATA_ITEM(type, id) : ENDPOINTS.ADMIN.REFERENCE_DATA_TYPE(type),
        { method: id ? 'PATCH' : 'POST', body },
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ADMIN_REFERENCE_DATA });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.REFERENCE_DATA });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.ADMIN_AUDIT_LOGS({}).slice(0, 2) });
    },
  });
}

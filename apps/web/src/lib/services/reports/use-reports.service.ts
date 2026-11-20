'use client';

import {
  MAX_REPORT_EVIDENCE_PHOTOS,
  type ReportCategory,
  type ReportStatus,
  validateUploadedFile,
} from '@shareplate/common';
import type { CreateReportInput, ResolveReportInput } from '@shareplate/validations';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';
import type {
  AdminReport,
  AdminReportDetail,
  MyReport,
  Paginated,
  PublicProfile,
  UploadedEvidence,
} from '@/lib/types/reports.types';

/** Public profile with rating average and completed handovers (FR-47). */
export function useGetPublicProfile(userId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.PUBLIC_PROFILE(userId),
    queryFn: () => apiRequest<PublicProfile>(ENDPOINTS.USERS.PUBLIC_PROFILE(userId)),
  });
}

/**
 * Uploads evidence photos to the private bucket (FR-44, NFR-10). Type and size are checked
 * here for instant feedback; the API re-validates the bytes and strips metadata.
 */
export function uploadReportEvidence(files: File[]): Promise<{ photos: UploadedEvidence[] }> {
  if (files.length > MAX_REPORT_EVIDENCE_PHOTOS) {
    return Promise.reject(new Error(`Attach at most ${MAX_REPORT_EVIDENCE_PHOTOS} photos`));
  }
  for (const file of files) {
    const check = validateUploadedFile({ mimeType: file.type, sizeBytes: file.size }, 'image');
    if (!check.valid) return Promise.reject(new Error(`${file.name}: ${check.message}`));
  }
  const formData = new FormData();
  for (const file of files) formData.append('files', file);
  return apiRequest(ENDPOINTS.REPORTS.EVIDENCE, { method: 'POST', body: formData });
}

export function useUploadReportEvidence() {
  return useMutation({ mutationFn: uploadReportEvidence });
}

export function useCreateReport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateReportInput) =>
      apiRequest<MyReport>(ENDPOINTS.REPORTS.BASE, { method: 'POST', body }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.REPORTS }),
  });
}

function reportQuery(params: { status?: ReportStatus; category?: ReportCategory; page: number; limit: number }) {
  return new URLSearchParams({
    ...(params.status ? { status: params.status } : {}),
    ...(params.category ? { category: params.category } : {}),
    page: String(params.page),
    limit: String(params.limit),
  }).toString();
}

/** The current user's reports and their status. */
export function useGetMyReports(params: { status?: ReportStatus; page: number; limit: number }) {
  return useQuery({
    queryKey: QUERY_KEYS.MY_REPORTS(params),
    queryFn: () => apiRequest<Paginated<MyReport>>(`${ENDPOINTS.REPORTS.MY}?${reportQuery(params)}`),
    placeholderData: keepPreviousData,
  });
}

/** The moderation queue (FR-46). */
export function useGetAdminReports(params: {
  status?: ReportStatus;
  category?: ReportCategory;
  page: number;
  limit: number;
}) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_REPORTS(params),
    queryFn: () =>
      apiRequest<Paginated<AdminReport>>(`${ENDPOINTS.ADMIN.REPORTS}?${reportQuery(params)}`),
    placeholderData: keepPreviousData,
  });
}

export function useGetAdminReport(reportId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.ADMIN_REPORT_DETAIL(reportId),
    queryFn: () => apiRequest<AdminReportDetail>(ENDPOINTS.ADMIN.REPORT_DETAIL(reportId)),
  });
}

function useAdminReportMutation<TVariables>(request: (variables: TVariables) => Promise<AdminReportDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: request,
    onSuccess: (report) => {
      queryClient.setQueryData(QUERY_KEYS.ADMIN_REPORT_DETAIL(report.id), report);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.REPORTS });
    },
  });
}

export function useStartReportReview() {
  return useAdminReportMutation((reportId: string) =>
    apiRequest<AdminReportDetail>(ENDPOINTS.ADMIN.REPORT_REVIEW(reportId), { method: 'POST' }),
  );
}

export function useResolveReport() {
  return useAdminReportMutation(({ id, body }: { id: string; body: ResolveReportInput }) =>
    apiRequest<AdminReportDetail>(ENDPOINTS.ADMIN.REPORT_RESOLVE(id), { method: 'POST', body }),
  );
}

'use client';

import type { DonorType, SupportedLocale, UserRole, UserStatus } from '@shareplate/common';
import { useQuery } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';
import { QUERY_KEYS } from '@/lib/constants/query-keys.constants';

export interface MyProfileResponse {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  donorType: DonorType | null;
  status: UserStatus;
  language: SupportedLocale;
  avatarUrl: string | null;
  termsAcceptedAt: string;
  privacyAcceptedAt: string;
  privateDetails: {
    addressLine: string | null;
    areaId: string | null;
    secondaryPhone: string | null;
    lat: number | null;
    lng: number | null;
  };
  notificationPreferences: {
    eventType: string;
    inApp: boolean;
    email: boolean;
    sms: boolean;
    webPush: boolean;
  }[];
}

export function useGetMyProfile() {
  return useQuery({
    queryKey: QUERY_KEYS.ME,
    queryFn: () => apiRequest<MyProfileResponse>(ENDPOINTS.USERS.ME),
  });
}

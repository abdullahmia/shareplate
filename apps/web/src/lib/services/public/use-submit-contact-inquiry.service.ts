'use client';

import type { ContactInquiryInput } from '@shareplate/validations';
import { useMutation } from '@tanstack/react-query';
import { apiRequest } from '@/lib/config/api.config';
import { ENDPOINTS } from '@/lib/constants/endpoints.constants';

export interface ContactInquiryReceipt {
  id: string;
  createdAt: string;
}

/** Sends a Contact page message to Shareplat support (FR-58); rate-limited per IP by the API. */
export function useSubmitContactInquiry() {
  return useMutation({
    mutationFn: (body: ContactInquiryInput) =>
      apiRequest<ContactInquiryReceipt>(ENDPOINTS.PUBLIC.CONTACT, { method: 'POST', body }),
  });
}

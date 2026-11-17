import type { ErrorCode } from '../constants/platform.constants';
import type { SupportedLocale, UserRole, UserStatus, VerificationStatus } from '../enums/domain.enums';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  meta?: PaginationMeta;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  errorCode: ErrorCode | string;
  message: string;
  details?: Record<string, string[]> | unknown;
  timestamp: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface AuthenticatedUser {
  id: string;
  email?: string | null;
  phone?: string | null;
  name: string;
  role: UserRole;
  status: UserStatus;
  language: SupportedLocale;
  organizationId?: string | null;
  organizationVerificationStatus?: VerificationStatus | null;
}

import type { ApiErrorResponse } from '@shareplate/common';
import { localStorageService } from '@/lib/storages/local.storage';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { ApiClientError } from './api-error.config';
import { envConfig } from './env.config';

/** Where a restricted account lands; the login page explains why. */
export const RESTRICTED_PARAM = 'restricted';

let signedOutAsRestricted = false;

/** True once this page signed out a restricted account, so other redirects explain why. */
export function wasSignedOutAsRestricted(): boolean {
  return signedOutAsRestricted;
}

function signOutRestrictedAccount() {
  signedOutAsRestricted = true;
  localStorageService.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorageService.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  document.cookie = 'shareplate_role=; Path=/; Max-Age=0; SameSite=Lax';
  if (!window.location.pathname.startsWith('/login')) {
    window.location.assign(`/login?${RESTRICTED_PARAM}=1`);
  }
}

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

function buildRequest(path: string, options: ApiRequestOptions): [string, RequestInit] {
  const token = localStorageService.getItem<string>(STORAGE_KEYS.ACCESS_TOKEN);
  const headers = new Headers(options.headers);

  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  return [
    `${envConfig.apiUrl}${path}`,
    {
      ...options,
      headers,
      body:
        options.body instanceof FormData
          ? options.body
          : options.body !== undefined
            ? JSON.stringify(options.body)
            : undefined,
    },
  ];
}

async function toApiError(response: Response): Promise<ApiClientError> {
  let errorPayload: ApiErrorResponse;
  try {
    errorPayload = (await response.json()) as ApiErrorResponse;
  } catch {
    errorPayload = {
      success: false,
      statusCode: response.status,
      errorCode: 'INTERNAL_SERVER_ERROR',
      message: response.statusText || 'Request failed',
      timestamp: new Date().toISOString(),
    };
  }
  // A suspended or banned account is signed out at once (FR-46)
  if (errorPayload.errorCode === 'ACCOUNT_RESTRICTED' && typeof window !== 'undefined') {
    signOutRestrictedAccount();
  }
  return new ApiClientError(errorPayload);
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const response = await fetch(...buildRequest(path, options));
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

/** Fetches a file the API generates (e.g. a PDF) with the session token, as a Blob. */
export async function apiDownload(path: string, options: ApiRequestOptions = {}): Promise<Blob> {
  const response = await fetch(...buildRequest(path, options));
  if (!response.ok) throw await toApiError(response);
  return response.blob();
}

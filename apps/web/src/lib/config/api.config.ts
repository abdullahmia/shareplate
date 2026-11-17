import type { ApiErrorResponse } from '@shareplate/common';
import { localStorageService } from '@/lib/storages/local.storage';
import { STORAGE_KEYS } from '@/lib/constants/storage-keys.constants';
import { ApiClientError } from './api-error.config';
import { envConfig } from './env.config';

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const token = localStorageService.getItem<string>(STORAGE_KEYS.ACCESS_TOKEN);
  const headers = new Headers(options.headers);

  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }

  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(`${envConfig.apiUrl}${path}`, {
    ...options,
    headers,
    body:
      options.body instanceof FormData
        ? options.body
        : options.body !== undefined
          ? JSON.stringify(options.body)
          : undefined,
  });

  if (!response.ok) {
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
    throw new ApiClientError(errorPayload);
  }

  return (await response.json()) as T;
}

import { ApiClientError } from '@/lib/config/api-error.config';

export function extractFormErrorMessage(error: unknown, fallback = 'An error occurred'): string {
  if (error instanceof ApiClientError) {
    return error.message;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return fallback;
}

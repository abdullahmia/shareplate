import { describe, expect, it } from 'vitest';
import { ApiClientError } from '@/lib/config/api-error.config';
import { extractFormErrorMessage } from './form-errors.utils';

describe('extractFormErrorMessage', () => {
  it('returns message from ApiClientError', () => {
    const err = new ApiClientError({
      success: false,
      statusCode: 400,
      errorCode: 'VALIDATION_ERROR',
      message: 'Expiry time must be in the future',
      timestamp: new Date().toISOString(),
    });
    expect(extractFormErrorMessage(err)).toBe('Expiry time must be in the future');
  });

  it('returns fallback on unknown error shape', () => {
    expect(extractFormErrorMessage(null, 'Fallback message')).toBe('Fallback message');
  });
});

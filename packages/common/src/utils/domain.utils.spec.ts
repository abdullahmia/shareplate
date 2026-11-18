import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
} from '../constants/platform.constants';
import {
  calculateImpactMetrics,
  computeApproxLocation,
  detectMimeTypeFromMagicBytes,
  validateUploadedFile,
} from './domain.utils';

describe('detectMimeTypeFromMagicBytes (NFR-10)', () => {
  it('detects PDF, JPEG, PNG and WEBP signatures', () => {
    expect(detectMimeTypeFromMagicBytes(new TextEncoder().encode('%PDF-1.7\n'))).toBe(
      'application/pdf',
    );
    expect(detectMimeTypeFromMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(
      'image/jpeg',
    );
    expect(
      detectMimeTypeFromMagicBytes(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]),
      ),
    ).toBe('image/png');
    expect(detectMimeTypeFromMagicBytes(new TextEncoder().encode('RIFF\0\0\0\0WEBPVP8 '))).toBe(
      'image/webp',
    );
  });

  it('returns null for executables, truncated headers and empty files', () => {
    expect(detectMimeTypeFromMagicBytes(new Uint8Array([0x4d, 0x5a, 0x90, 0x00]))).toBeNull();
    expect(detectMimeTypeFromMagicBytes(new TextEncoder().encode('%PD'))).toBeNull();
    expect(detectMimeTypeFromMagicBytes(new TextEncoder().encode('JUNK\0\0\0\0WEBP'))).toBeNull();
    expect(detectMimeTypeFromMagicBytes(new Uint8Array())).toBeNull();
  });
});

describe('validateUploadedFile (NFR-10)', () => {
  it('accepts valid image under 5 MB', () => {
    const result = validateUploadedFile(
      { mimeType: 'image/jpeg', sizeBytes: 2 * 1024 * 1024 },
      'image',
    );
    expect(result.valid).toBe(true);
  });

  it('rejects image exceeding 5 MB', () => {
    const result = validateUploadedFile(
      { mimeType: 'image/png', sizeBytes: MAX_IMAGE_SIZE_BYTES + 1 },
      'image',
    );
    expect(result.valid).toBe(false);
    expect(result.errorCode).toBe(ERROR_CODES.FILE_TOO_LARGE);
  });

  it('rejects disallowed MIME type for image', () => {
    const result = validateUploadedFile(
      { mimeType: 'application/x-msdownload', sizeBytes: 1024 },
      'image',
    );
    expect(result.valid).toBe(false);
    expect(result.errorCode).toBe(ERROR_CODES.UNSUPPORTED_FILE_TYPE);
  });

  it('accepts valid PDF document under 10 MB', () => {
    const result = validateUploadedFile(
      { mimeType: 'application/pdf', sizeBytes: 8 * 1024 * 1024 },
      'document',
    );
    expect(result.valid).toBe(true);
  });

  it('rejects document exceeding 10 MB', () => {
    const result = validateUploadedFile(
      { mimeType: 'application/pdf', sizeBytes: MAX_DOCUMENT_SIZE_BYTES + 10 },
      'document',
    );
    expect(result.valid).toBe(false);
    expect(result.errorCode).toBe(ERROR_CODES.FILE_TOO_LARGE);
  });
});

describe('computeApproxLocation (FR-17)', () => {
  it('offsets exact coordinates so exact location is not exposed publicly', () => {
    const exact = { lat: 23.780887, lng: 90.416105 };
    const approx = computeApproxLocation(exact.lat, exact.lng, 250);
    expect(approx.lat).not.toBe(exact.lat);
    expect(approx.lng).not.toBe(exact.lng);
    expect(Math.abs(approx.lat - exact.lat)).toBeLessThan(0.01);
  });
});

describe('calculateImpactMetrics (FR-50)', () => {
  it('calculates estimated meals and kg accurately', () => {
    const metrics = calculateImpactMetrics(10, 2.5, 1.0);
    expect(metrics).toEqual({ estimatedMeals: 25, estimatedKg: 10 });
  });
});

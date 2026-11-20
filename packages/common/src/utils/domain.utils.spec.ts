import { describe, expect, it } from 'vitest';
import {
  ERROR_CODES,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
} from '../constants/platform.constants';
import {
  calculateImpactMetrics,
  computeApproxLocation,
  defaultNotificationChannels,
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

describe('computeApproxLocation (FR-17, Sec 8.3)', () => {
  const distanceMeters = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const dLat = toRad(b.lat - a.lat);
    const dLng = toRad(b.lng - a.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
  };

  it('moves the public point away from the exact address but stays within ~350 m', () => {
    const exact = { lat: 23.780887, lng: 90.416105 };
    const approx = computeApproxLocation(exact.lat, exact.lng);
    expect(approx).not.toEqual(exact);
    expect(distanceMeters(exact, approx)).toBeLessThan(360);
  });

  it('maps nearby addresses in the same cell to one point, so repeats cannot be averaged', () => {
    const a = computeApproxLocation(23.7801, 90.4161);
    const b = computeApproxLocation(23.78015, 90.41612);
    expect(a).toEqual(b);
    expect(computeApproxLocation(23.7801, 90.4161)).toEqual(a);
  });
});

describe('calculateImpactMetrics (FR-50)', () => {
  it('calculates estimated meals and kg accurately', () => {
    const metrics = calculateImpactMetrics(10, 2.5, 1.0);
    expect(metrics).toEqual({ estimatedMeals: 25, estimatedKg: 10 });
  });

  it('rounds half-up to 2 decimals without float drift, like Postgres ROUND', () => {
    // 1.15 * 3 is 3.4499999999999997 in binary floats
    expect(calculateImpactMetrics(1.15, 3, 0.4)).toEqual({ estimatedMeals: 3.45, estimatedKg: 0.46 });
    expect(calculateImpactMetrics(3, 0.3355, 0.0001)).toEqual({ estimatedMeals: 1.01, estimatedKg: 0 });
    expect(calculateImpactMetrics('12.50', '10.0000', '4.0000')).toEqual({
      estimatedMeals: 125,
      estimatedKg: 50,
    });
  });

  it('returns zero for a non-positive quantity or an invalid rate', () => {
    expect(calculateImpactMetrics(0, 2.5, 1)).toEqual({ estimatedMeals: 0, estimatedKg: 0 });
    expect(calculateImpactMetrics(5, 0, 1)).toEqual({ estimatedMeals: 0, estimatedKg: 0 });
  });
});

describe('defaultNotificationChannels (FR-38, FR-39, FR-42)', () => {
  it('emails key events and texts only time-critical ones', () => {
    expect(defaultNotificationChannels('claim_accepted')).toEqual({ email: true, sms: true });
    expect(defaultNotificationChannels('claim_received')).toEqual({ email: true, sms: false });
    expect(defaultNotificationChannels('pickup_reminder_1h')).toEqual({ email: false, sms: true });
    expect(defaultNotificationChannels('listing_expired')).toEqual({ email: false, sms: false });
  });
});

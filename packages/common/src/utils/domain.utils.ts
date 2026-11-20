import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  DEFAULT_EMAIL_EVENTS,
  ERROR_CODES,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  SMS_ELIGIBLE_EVENTS,
} from '../constants/platform.constants';
import type { NotificationEventType } from '../enums/domain.enums';

export interface FileValidationResult {
  valid: boolean;
  errorCode?: string;
  message?: string;
}

/**
 * Validates uploaded image or document file metadata against NFR-10 rules.
 */
export function validateUploadedFile(
  file: { mimeType: string; sizeBytes: number },
  kind: 'image' | 'document',
): FileValidationResult {
  const maxBytes = kind === 'image' ? MAX_IMAGE_SIZE_BYTES : MAX_DOCUMENT_SIZE_BYTES;
  const allowedMimes: readonly string[] =
    kind === 'image' ? ALLOWED_IMAGE_MIME_TYPES : ALLOWED_DOCUMENT_MIME_TYPES;

  if (!allowedMimes.includes(file.mimeType)) {
    return {
      valid: false,
      errorCode: ERROR_CODES.UNSUPPORTED_FILE_TYPE,
      message: `Unsupported file type "${file.mimeType}". Allowed: ${allowedMimes.join(', ')}`,
    };
  }

  if (file.sizeBytes <= 0 || file.sizeBytes > maxBytes) {
    const maxMb = maxBytes / (1024 * 1024);
    return {
      valid: false,
      errorCode: ERROR_CODES.FILE_TOO_LARGE,
      message: `File size exceeds maximum limit of ${maxMb} MB`,
    };
  }

  return { valid: true };
}

const FILE_SIGNATURES: { mimeType: string; offset: number; bytes: number[] }[] = [
  { mimeType: 'application/pdf', offset: 0, bytes: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  { mimeType: 'image/jpeg', offset: 0, bytes: [0xff, 0xd8, 0xff] },
  { mimeType: 'image/png', offset: 0, bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] },
  { mimeType: 'image/webp', offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] }, // RIFF....WEBP
];

/**
 * Detects a file's real MIME type from its leading magic bytes, so a renamed executable
 * cannot pass as a PDF or image (NFR-10). Returns null when the signature is unknown.
 */
export function detectMimeTypeFromMagicBytes(bytes: Uint8Array): string | null {
  const match = FILE_SIGNATURES.find((sig) =>
    sig.bytes.every((byte, idx) => bytes[sig.offset + idx] === byte),
  );
  if (match?.mimeType === 'image/webp') {
    const isRiff = [0x52, 0x49, 0x46, 0x46].every((byte, idx) => bytes[idx] === byte);
    return isRiff ? match.mimeType : null;
  }
  return match?.mimeType ?? null;
}

const METERS_PER_DEGREE_LAT = 111_320;

/**
 * Public, approximate coordinates for a listing so discovery maps and distance search never
 * expose the exact pickup address (FR-17, Sec 8.3).
 *
 * The point is snapped to the centre of a ~`cellMeters` grid cell (default 500 m, so at most
 * ~350 m from the real spot). Snapping is used instead of an offset because:
 * - a fixed offset is reversible by anyone who knows it, and
 * - a random offset leaks the address once a donor posts several listings from it, since
 *   averaging the published points converges on the real location.
 * Every address inside a cell maps to the same public point, which reveals nothing finer.
 */
export function computeApproxLocation(
  lat: number,
  lng: number,
  cellMeters = 500,
): { lat: number; lng: number } {
  const latStep = cellMeters / METERS_PER_DEGREE_LAT;
  const approxLat = (Math.floor(lat / latStep) + 0.5) * latStep;
  // Longitude cells are sized at the snapped latitude so the grid is stable within a row
  const lngStep = cellMeters / (METERS_PER_DEGREE_LAT * Math.cos((Math.PI * approxLat) / 180));
  const approxLng = (Math.floor(lng / lngStep) + 0.5) * lngStep;

  return {
    lat: Number(approxLat.toFixed(6)),
    lng: Number(approxLng.toFixed(6)),
  };
}

/**
 * `quantity × rate` rounded half-up to 2 decimals, matching Postgres `ROUND(numeric, 2)`.
 * Quantities carry 2 decimals and rates 4 (`NUMERIC(10,2)` / `NUMERIC(10,4)`), so the product
 * is computed on scaled integers instead of binary floats (e.g. `1.15 × 3` is exactly 3.45).
 */
function multiplyRounded(quantity: number, rate: number): number {
  const scaled = BigInt(Math.round(quantity * 100)) * BigInt(Math.round(rate * 10_000));
  return Number((scaled + 5_000n) / 10_000n) / 100;
}

/**
 * Estimates meals served and kilograms saved using configurable unit conversion rates (FR-50).
 * Accepts the `NUMERIC` strings `pg` returns as well as numbers.
 */
export function calculateImpactMetrics(
  quantity: number | string,
  mealsPerUnit: number | string,
  kgPerUnit: number | string,
): { estimatedMeals: number; estimatedKg: number } {
  const q = Number(quantity);
  const meals = Number(mealsPerUnit);
  const kg = Number(kgPerUnit);
  if (!(q > 0) || !(meals > 0) || !(kg >= 0)) {
    return { estimatedMeals: 0, estimatedKg: 0 };
  }
  return { estimatedMeals: multiplyRounded(q, meals), estimatedKg: multiplyRounded(q, kg) };
}

/**
 * Channels an event uses when the user has not saved a preference for it (FR-38, FR-39,
 * FR-42). SMS is never offered for events outside `SMS_ELIGIBLE_EVENTS`.
 */
export function defaultNotificationChannels(eventType: NotificationEventType): {
  email: boolean;
  sms: boolean;
} {
  return {
    email: DEFAULT_EMAIL_EVENTS.includes(eventType),
    sms: SMS_ELIGIBLE_EVENTS.includes(eventType),
  };
}

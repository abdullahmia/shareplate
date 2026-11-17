import {
  ALLOWED_DOCUMENT_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ERROR_CODES,
  MAX_DOCUMENT_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
} from '../constants/platform.constants';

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

/**
 * Offsets exact coordinates by ~250 meters deterministically/pseudo-randomly
 * so public discovery maps do not leak exact residential/donor addresses (FR-17, Sec 8.3).
 */
export function computeApproxLocation(
  lat: number,
  lng: number,
  offsetMeters = 250,
): { lat: number; lng: number } {
  const earthRadiusMeters = 6378137;
  const dLat = (offsetMeters / earthRadiusMeters) * (180 / Math.PI);
  const dLng =
    (offsetMeters / (earthRadiusMeters * Math.cos((Math.PI * lat) / 180))) * (180 / Math.PI);

  return {
    lat: Number((lat + dLat * 0.7).toFixed(6)),
    lng: Number((lng + dLng * 0.7).toFixed(6)),
  };
}

/**
 * Estimates meals served and kilograms saved using configurable unit conversion rates (FR-50).
 */
export function calculateImpactMetrics(
  quantity: number,
  mealsPerUnit: number,
  kgPerUnit: number,
): { estimatedMeals: number; estimatedKg: number } {
  if (quantity <= 0 || mealsPerUnit <= 0 || kgPerUnit < 0) {
    return { estimatedMeals: 0, estimatedKg: 0 };
  }
  return {
    estimatedMeals: Number((quantity * mealsPerUnit).toFixed(2)),
    estimatedKg: Number((quantity * kgPerUnit).toFixed(2)),
  };
}

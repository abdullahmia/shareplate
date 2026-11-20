import { BadRequestException } from '@nestjs/common';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  detectMimeTypeFromMagicBytes,
  ERROR_CODES,
  MAX_IMAGE_SIZE_BYTES,
  validateUploadedFile,
} from '@shareplate/common';
import type { FastifyRequest } from 'fastify';
import { stripImageMetadata } from './image-metadata.util';

export interface ImageUpload {
  fileName: string;
  buffer: Buffer;
}

export interface PreparedImage {
  mimeType: string;
  extension: string;
  buffer: Buffer;
}

export const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/**
 * Reads up to `maxFiles` image parts from a multipart request (NFR-10). Size and count
 * limits are enforced while streaming, so an oversized upload is rejected early.
 */
export async function readMultipartImages(
  request: FastifyRequest,
  maxFiles: number,
): Promise<ImageUpload[]> {
  if (!request.isMultipart()) {
    throw new BadRequestException({
      errorCode: ERROR_CODES.VALIDATION_ERROR,
      message: 'Expected a multipart/form-data upload',
    });
  }

  const uploads: ImageUpload[] = [];
  try {
    const parts = request.parts({
      limits: { fileSize: MAX_IMAGE_SIZE_BYTES, files: maxFiles, fields: 5 },
    });
    for await (const part of parts) {
      if (part.type === 'file') {
        uploads.push({ fileName: part.filename, buffer: await part.toBuffer() });
      }
    }
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === 'FST_REQ_FILE_TOO_LARGE') {
      throw new BadRequestException({
        errorCode: ERROR_CODES.FILE_TOO_LARGE,
        message: 'Each photo must be 5 MB or smaller',
      });
    }
    if (code === 'FST_FILES_LIMIT') {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: `Upload at most ${maxFiles} photos at a time`,
      });
    }
    if (code?.startsWith('FST_')) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: (error as Error).message,
      });
    }
    throw error;
  }

  if (uploads.length === 0) {
    throw new BadRequestException({
      errorCode: ERROR_CODES.VALIDATION_ERROR,
      message: 'At least one photo is required',
      details: { files: ['At least one photo is required'] },
    });
  }
  return uploads;
}

/**
 * Checks an image by its magic bytes and size, and strips EXIF/GPS metadata (NFR-10), so no
 * stored photo reveals where it was taken.
 */
export function prepareImageUpload(upload: ImageUpload): PreparedImage {
  const mimeType = detectMimeTypeFromMagicBytes(upload.buffer);
  if (!mimeType || !(ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mimeType)) {
    throw new BadRequestException({
      errorCode: ERROR_CODES.UNSUPPORTED_FILE_TYPE,
      message: `"${upload.fileName}" is not a supported image. Allowed: JPG, PNG, WEBP`,
    });
  }

  const sizeCheck = validateUploadedFile({ mimeType, sizeBytes: upload.buffer.length }, 'image');
  if (!sizeCheck.valid) {
    throw new BadRequestException({
      errorCode: sizeCheck.errorCode,
      message: `"${upload.fileName}": ${sizeCheck.message}`,
    });
  }

  const buffer = stripImageMetadata(upload.buffer, mimeType);
  if (!buffer) {
    throw new BadRequestException({
      errorCode: ERROR_CODES.UNSUPPORTED_FILE_TYPE,
      message: `"${upload.fileName}" is damaged or not a valid image`,
    });
  }
  return { mimeType, extension: IMAGE_EXTENSIONS[mimeType]!, buffer };
}

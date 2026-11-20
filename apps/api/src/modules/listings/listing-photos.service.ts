import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  detectMimeTypeFromMagicBytes,
  ERROR_CODES,
  MAX_LISTING_PHOTOS,
  STORAGE_BUCKETS,
  validateUploadedFile,
} from '@shareplate/common';
import { randomUUID } from 'node:crypto';
import { stripImageMetadata } from '../../common/utils/image-metadata.util';
import { DatabaseService } from '../../database/database.service';

export interface PhotoUpload {
  fileName: string;
  buffer: Buffer;
}

const IMAGE_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const STORED_PHOTO_NAME = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

/**
 * Listing photos (FR-14, NFR-10): validated by magic bytes and size, stripped of EXIF/GPS
 * metadata, and stored in the public `listing-photos` bucket under `<donorId>/`.
 */
@Injectable()
export class ListingPhotosService {
  private readonly logger = new Logger(ListingPhotosService.name);

  constructor(private readonly databaseService: DatabaseService) {}

  async uploadPhotos(donorId: string, uploads: PhotoUpload[]) {
    if (uploads.length === 0 || uploads.length > MAX_LISTING_PHOTOS) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: `Upload between 1 and ${MAX_LISTING_PHOTOS} photos`,
      });
    }

    // Validate every file before storing any, so a bad file does not leave partial uploads
    const prepared = uploads.map((upload) => this.preparePhoto(upload));
    const storage = this.storage();
    const stored: { url: string; path: string }[] = [];

    for (const photo of prepared) {
      const path = `${donorId}/${randomUUID()}.${IMAGE_EXTENSIONS[photo.mimeType]}`;
      const { error } = await storage.upload(path, photo.buffer, {
        contentType: photo.mimeType,
        upsert: false,
      });
      if (error) {
        this.logger.error(`Listing photo upload failed: ${error.message}`);
        if (stored.length > 0) {
          await storage.remove(stored.map((item) => item.path));
        }
        throw new InternalServerErrorException({
          errorCode: ERROR_CODES.INTERNAL_SERVER_ERROR,
          message: 'Failed to store the photos, please try again',
        });
      }
      stored.push({ path, url: storage.getPublicUrl(path).data.publicUrl });
    }

    return { photos: stored };
  }

  /**
   * Ensures every photo URL points to a file this Donor uploaded through `uploadPhotos`, so a
   * listing cannot embed arbitrary external images or another donor's files.
   */
  assertOwnedPhotoUrls(donorId: string, urls: string[]): void {
    const prefix = this.publicUrlPrefix(donorId);
    const invalid = urls.filter((url) => {
      if (!url.startsWith(prefix)) return true;
      return !STORED_PHOTO_NAME.test(url.slice(prefix.length));
    });
    if (invalid.length > 0) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Photos must be uploaded through Shareplat before they are attached',
        details: { photos: ['Photos must be uploaded through Shareplat before they are attached'] },
      });
    }
  }

  private preparePhoto(upload: PhotoUpload): { mimeType: string; buffer: Buffer } {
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
    return { mimeType, buffer };
  }

  private publicUrlPrefix(donorId: string): string {
    const marker = '__prefix__';
    const url = this.storage().getPublicUrl(`${donorId}/${marker}`).data.publicUrl;
    return url.slice(0, url.length - marker.length);
  }

  private storage() {
    return this.databaseService.supabaseAdmin.storage.from(STORAGE_BUCKETS.LISTING_PHOTOS);
  }
}

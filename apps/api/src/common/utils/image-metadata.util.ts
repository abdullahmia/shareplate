/**
 * Removes embedded metadata (EXIF incl. GPS coordinates, XMP, IPTC, text chunks) from
 * JPEG, PNG and WebP images before they are stored in a public bucket. Phone cameras write
 * the exact GPS position into photos, which would otherwise reveal a Donor's pickup address
 * that the platform deliberately hides until a claim is accepted (FR-17, Sec 8.3).
 *
 * JPEG orientation is kept (as a minimal EXIF block) so phone photos are not shown sideways.
 * Returns null when the file is not a well-formed image of the given type.
 */
export function stripImageMetadata(buffer: Buffer, mimeType: string): Buffer | null {
  try {
    switch (mimeType) {
      case 'image/jpeg':
        return stripJpeg(buffer);
      case 'image/png':
        return stripPng(buffer);
      case 'image/webp':
        return stripWebp(buffer);
      default:
        return null;
    }
  } catch {
    return null;
  }
}

const JPEG_APP1 = 0xe1; // EXIF / XMP
const JPEG_APP13 = 0xed; // Photoshop IPTC
const JPEG_COM = 0xfe; // Comment
const JPEG_SOS = 0xda; // Start of scan: entropy-coded data follows

function stripJpeg(buffer: Buffer): Buffer | null {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;

  const kept: Buffer[] = [buffer.subarray(0, 2)];
  let orientation: number | null = null;
  let offset = 2;

  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) return null;
    // Skip fill bytes between markers
    while (buffer[offset] === 0xff && offset < buffer.length) offset += 1;
    const marker = buffer[offset]!;
    const markerStart = offset - 1;
    offset += 1;

    // Standalone markers (RSTn, TEM) carry no length
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) {
      kept.push(Buffer.from([0xff, marker]));
      continue;
    }
    if (offset + 2 > buffer.length) return null;
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length) return null;
    const segmentEnd = offset + length;

    if (marker === JPEG_SOS) {
      // Image data runs to the end of the file; copy it verbatim
      kept.push(buffer.subarray(markerStart, buffer.length));
      break;
    }

    if (marker === JPEG_APP1) {
      orientation ??= readExifOrientation(buffer.subarray(offset + 2, segmentEnd));
    } else if (marker !== JPEG_APP13 && marker !== JPEG_COM) {
      kept.push(buffer.subarray(markerStart, segmentEnd));
    }
    offset = segmentEnd;
  }

  if (orientation && orientation !== 1) {
    // Insert right after SOI (and JFIF APP0 if present, which must come first)
    const insertAt = kept.length > 1 && kept[1]![1] === 0xe0 ? 2 : 1;
    kept.splice(insertAt, 0, buildOrientationExif(orientation));
  }
  return Buffer.concat(kept);
}

/** Reads the Orientation tag (0x0112) from IFD0 of an APP1 "Exif\0\0" payload. */
function readExifOrientation(payload: Buffer): number | null {
  if (payload.length < 14 || payload.toString('latin1', 0, 6) !== 'Exif\0\0') return null;
  const tiff = payload.subarray(6);
  const littleEndian = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (at: number) => (littleEndian ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (littleEndian ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));

  const ifdOffset = u32(4);
  if (ifdOffset + 2 > tiff.length) return null;
  const entries = u16(ifdOffset);
  for (let i = 0; i < entries; i += 1) {
    const entry = ifdOffset + 2 + i * 12;
    if (entry + 12 > tiff.length) return null;
    if (u16(entry) === 0x0112) {
      const value = u16(entry + 8);
      return value >= 1 && value <= 8 ? value : null;
    }
  }
  return null;
}

/** A minimal big-endian EXIF APP1 segment holding only the Orientation tag. */
function buildOrientationExif(orientation: number): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write('MM', 0, 'latin1');
  tiff.writeUInt16BE(42, 2);
  tiff.writeUInt32BE(8, 4); // IFD0 offset
  tiff.writeUInt16BE(1, 8); // one entry
  tiff.writeUInt16BE(0x0112, 10); // Orientation
  tiff.writeUInt16BE(3, 12); // SHORT
  tiff.writeUInt32BE(1, 14); // count
  tiff.writeUInt16BE(orientation, 18);
  tiff.writeUInt32BE(0, 22); // no next IFD

  const payload = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const header = Buffer.alloc(4);
  header.writeUInt8(0xff, 0);
  header.writeUInt8(JPEG_APP1, 1);
  header.writeUInt16BE(payload.length + 2, 2);
  return Buffer.concat([header, payload]);
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_METADATA_CHUNKS = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);

function stripPng(buffer: Buffer): Buffer | null {
  if (buffer.length < 8 || !buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;

  const kept: Buffer[] = [PNG_SIGNATURE];
  let offset = 8;
  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const chunkEnd = offset + 12 + length;
    if (chunkEnd > buffer.length) return null;
    if (!PNG_METADATA_CHUNKS.has(type)) kept.push(buffer.subarray(offset, chunkEnd));
    offset = chunkEnd;
    if (type === 'IEND') return Buffer.concat(kept);
  }
  return null;
}

const WEBP_VP8X_EXIF_FLAG = 0x08;
const WEBP_VP8X_XMP_FLAG = 0x04;

function stripWebp(buffer: Buffer): Buffer | null {
  if (
    buffer.length < 12 ||
    buffer.toString('latin1', 0, 4) !== 'RIFF' ||
    buffer.toString('latin1', 8, 12) !== 'WEBP'
  ) {
    return null;
  }

  const chunks: Buffer[] = [];
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const fourCC = buffer.toString('latin1', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const chunkEnd = offset + 8 + size + (size % 2);
    if (offset + 8 + size > buffer.length) return null;

    if (fourCC !== 'EXIF' && fourCC !== 'XMP ') {
      const chunk = Buffer.from(buffer.subarray(offset, Math.min(chunkEnd, buffer.length)));
      if (fourCC === 'VP8X' && size >= 1) {
        chunk[8] = chunk[8]! & ~(WEBP_VP8X_EXIF_FLAG | WEBP_VP8X_XMP_FLAG);
      }
      chunks.push(chunk);
    }
    offset = chunkEnd;
  }

  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'latin1');
  header.writeUInt32LE(body.length + 4, 4);
  header.write('WEBP', 8, 'latin1');
  return Buffer.concat([header, body]);
}

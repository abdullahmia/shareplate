import { sql } from 'drizzle-orm';
import { customType } from 'drizzle-orm/pg-core';

export interface GeoPoint {
  lat: number;
  lng: number;
}

const WKB_POINT_TYPE = 1;
const EWKB_SRID_FLAG = 0x20000000;

/**
 * Decodes the hex (E)WKB text Postgres returns for a PostGIS point:
 * byte order, geometry type (with an SRID flag), optional SRID, then X (lng) and Y (lat).
 */
export function parseEwkbPoint(hex: string): GeoPoint {
  const bytes = Buffer.from(hex, 'hex');
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const littleEndian = view.getUint8(0) === 1;
  const type = view.getUint32(1, littleEndian);
  if ((type & 0xffff) !== WKB_POINT_TYPE) {
    throw new Error(`Expected a PostGIS point, received geometry type ${type & 0xffff}`);
  }
  const offset = type & EWKB_SRID_FLAG ? 9 : 5;
  return {
    lng: view.getFloat64(offset, littleEndian),
    lat: view.getFloat64(offset + 8, littleEndian),
  };
}

/** A `GEOGRAPHY(POINT, 4326)` column, read and written as `{ lat, lng }`. */
export const geographyPoint = customType<{ data: GeoPoint; driverData: string }>({
  dataType: () => 'geography(Point,4326)',
  toDriver: ({ lat, lng }) => sql`ST_SetSRID(ST_MakePoint(${lng}, ${lat}), 4326)::geography`,
  fromDriver: parseEwkbPoint,
});

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { createListingSchema, updateListingSchema } from '@shareplate/validations';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import { stripImageMetadata } from '../src/common/utils/image-metadata.util';
import { DatabaseService } from '../src/database/database.service';
import { ListingPhotosService } from '../src/modules/listings/listing-photos.service';
import { ListingsService } from '../src/modules/listings/listings.service';
import { SearchAlertsService } from '../src/modules/search-alerts/search-alerts.service';

function alertsMock() {
  return { notifyMatchingAlerts: vi.fn().mockResolvedValue(0) } as unknown as SearchAlertsService;
}

const LISTING_ID = '44444444-4444-4444-8444-444444444444';
const PUBLIC_PREFIX = 'https://proj.supabase.co/storage/v1/object/public/listing-photos/';

const donor: AuthenticatedUser = {
  id: 'donor-1',
  name: 'Kacchi Bhai',
  role: 'donor',
  status: 'active',
  language: 'en',
};
const recipient: AuthenticatedUser = {
  id: 'recipient-1',
  name: 'Asha Shelter',
  role: 'recipient',
  status: 'active',
  language: 'en',
};
const admin: AuthenticatedUser = {
  id: 'admin-1',
  name: 'Platform Admin',
  role: 'admin',
  status: 'active',
  language: 'en',
};

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

function listingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: LISTING_ID,
    donor_id: donor.id,
    organization_id: null,
    title: 'Fresh Biryani Trays',
    description: null,
    category_id: 'cat-1',
    category_name_en: 'Cooked Meals',
    category_name_bn: 'রান্না করা খাবার',
    quantity: 20,
    remaining_quantity: 20,
    unit_id: 'unit-1',
    unit_code: 'portions',
    unit_name_en: 'Portions',
    unit_name_bn: 'প্লেট',
    dietary_tags: ['halal'],
    allergen_tags: [],
    allergens: [],
    storage_notes: 'Kept warm',
    prepared_at: inHours(-1),
    expires_at: inHours(4),
    pickup_window_start: inHours(0),
    pickup_window_end: inHours(3),
    auto_accept_first_claim: false,
    area_id: 'area-1',
    area_name_en: 'Dhanmondi',
    area_name_bn: 'ধানমন্ডি',
    approx_lat: 23.7463,
    approx_lng: 90.3745,
    photos: [],
    status: 'listed',
    template_source_id: null,
    recurring_schedule_id: null,
    donor_name: 'Kacchi Bhai',
    donor_verified: false,
    created_at: inHours(-1),
    updated_at: inHours(-1),
    ...overrides,
  };
}

const privateLocationRow = {
  exact_address: 'House 12, Road 5, Dhanmondi',
  lat: 23.7461,
  lng: 90.3742,
  pickup_instructions: 'Ring the bell',
  contact_phone: '+8801711000000',
};

interface DbSetup {
  listing?: Record<string, unknown> | null;
  claimStatuses?: string[];
  aggregates?: Partial<{
    accepted_quantity: number;
    pending_claims: number;
    accepted_claims: number;
    completed_claims: number;
  }>;
  cancelledClaims?: { id: string; recipient_id: string }[];
}

/** Routes SQL by its distinctive fragments; records every statement for assertions. */
function createDb(setup: DbSetup = {}) {
  const listing = setup.listing === undefined ? listingRow() : setup.listing;
  const handler = vi.fn(async (sql: string) => {
    if (sql.includes('INSERT INTO public.listings')) return { rows: [{ id: LISTING_ID }] };
    if (sql.includes('FROM public.listings') && sql.includes('FOR UPDATE') && !sql.includes('SKIP LOCKED')) {
      return { rows: listing ? [listing] : [] };
    }
    if (sql.includes('WHERE listing_id = $1 AND recipient_id = $2')) {
      return {
        rows: (setup.claimStatuses ?? []).map((status, idx) => ({ id: `claim-${idx}`, status, quantity: 5 })),
      };
    }
    if (sql.includes('accepted_quantity')) {
      return {
        rows: [
          {
            accepted_quantity: 0,
            pending_claims: 0,
            accepted_claims: 0,
            completed_claims: 0,
            ...setup.aggregates,
          },
        ],
      };
    }
    if (sql.includes('FROM public.listing_private_locations')) return { rows: [privateLocationRow] };
    if (sql.includes('UPDATE public.claims')) return { rows: setup.cancelledClaims ?? [] };
    if (sql.includes('category_ok')) {
      return { rows: [{ category_ok: true, unit_ok: true, area_ok: true, allergen_count: 0 }] };
    }
    if (sql.includes('WHERE l.id = $1')) return { rows: listing ? [listing] : [] };
    return { rows: [], rowCount: 0 };
  });
  const db = {
    query: handler,
    withTransaction: vi.fn(async (fn: (client: unknown) => unknown) => fn({ query: handler })),
    supabaseAdmin: {
      storage: {
        from: () => ({
          getPublicUrl: (p: string) => ({ data: { publicUrl: `${PUBLIC_PREFIX}${p}` } }),
          upload: vi.fn().mockResolvedValue({ error: null }),
          remove: vi.fn().mockResolvedValue({ error: null }),
        }),
      },
    },
  } as unknown as DatabaseService;
  const statements = () => handler.mock.calls.map((call) => String(call[0]));
  return { db, handler, statements };
}

function createService(setup: DbSetup = {}) {
  const ctx = createDb(setup);
  const service = new ListingsService(ctx.db, new ListingPhotosService(ctx.db), alertsMock());
  return { service, ...ctx };
}

const validCreate = {
  title: 'Fresh Biryani Trays',
  categoryId: '11111111-1111-4111-8111-111111111111',
  quantity: 20,
  unitId: '22222222-2222-4222-8222-222222222222',
  dietaryTags: ['halal'],
  storageNotes: 'Kept warm in insulated containers',
  preparedAt: inHours(-1),
  pickupWindowStart: inHours(0),
  pickupWindowEnd: inHours(3),
  expiresAt: inHours(4),
  areaId: '33333333-3333-4333-8333-333333333333',
  exactAddress: 'House 12, Road 5, Dhanmondi, Dhaka',
  lat: 23.7461,
  lng: 90.3742,
  contactPhone: '+8801711000000',
  safetyConfirmed: true,
};

describe('Spec 04: Food Listing Tests', () => {
  describe('Safety & Timing Validation (FR-15, NFR-22)', () => {
    const pipe = new ZodValidationPipe(createListingSchema);

    it('accepts a valid listing', () => {
      expect(() => pipe.transform(validCreate)).not.toThrow();
    });

    it.each([
      ['safety_confirmed: false', { safetyConfirmed: false }, 'safetyConfirmed'],
      [
        'expires_at in the past',
        { preparedAt: inHours(-5), pickupWindowStart: inHours(-4), pickupWindowEnd: inHours(-2), expiresAt: inHours(-1) },
        'expiresAt',
      ],
      ['pickup_window_end > expires_at', { pickupWindowEnd: inHours(5) }, 'pickupWindowEnd'],
    ])('returns 400 for %s', (_label, patch, field) => {
      try {
        pipe.transform({ ...validCreate, ...patch });
        expect.unreachable('should have thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestException);
        const details = (error as BadRequestException).getResponse() as {
          details: Record<string, string[]>;
        };
        expect(details.details[field]).toBeDefined();
      }
    });

    it('rejects an edit whose merged times break the pickup window rule', async () => {
      const { service } = createService();
      const input = updateListingSchema.parse({ pickupWindowEnd: inHours(4.5), safetyConfirmed: true });
      await expect(service.updateListing(donor, LISTING_ID, input, null)).rejects.toThrow(
        BadRequestException,
      );
    });
  });

  describe('Create (FR-14 to FR-17)', () => {
    it('stores only the grid-snapped point on the listing and the exact pin privately', async () => {
      const { service, handler } = createService();
      await service.createListing(donor, createListingSchema.parse(validCreate));

      const insertListing = handler.mock.calls.find((c) =>
        String(c[0]).includes('INSERT INTO public.listings'),
      )!;
      const params = insertListing[1] as unknown[];
      const [approxLng, approxLat] = [params[16], params[17]];
      expect([approxLat, approxLng]).not.toEqual([validCreate.lat, validCreate.lng]);

      const insertPrivate = handler.mock.calls.find((c) =>
        String(c[0]).includes('INSERT INTO public.listing_private_locations'),
      )!;
      expect(insertPrivate[1]).toEqual(
        expect.arrayContaining([validCreate.exactAddress, validCreate.lng, validCreate.lat]),
      );
    });

    it('rejects photo URLs that were not uploaded by this donor', async () => {
      const { service } = createService();
      const input = createListingSchema.parse({
        ...validCreate,
        photos: [`${PUBLIC_PREFIX}other-donor/11111111-1111-4111-8111-111111111111.jpg`],
      });
      await expect(service.createListing(donor, input)).rejects.toThrow(BadRequestException);
    });

    it('accepts photos from the donor folder', () => {
      const { db } = createDb();
      const photos = new ListingPhotosService(db);
      expect(() =>
        photos.assertOwnedPhotoUrls(donor.id, [
          `${PUBLIC_PREFIX}${donor.id}/11111111-1111-4111-8111-111111111111.webp`,
        ]),
      ).not.toThrow();
      expect(() =>
        photos.assertOwnedPhotoUrls(donor.id, [`${PUBLIC_PREFIX}${donor.id}/../x/evil.jpg`]),
      ).toThrow(BadRequestException);
    });
  });

  describe('Location Privacy (FR-17, Sec 8.3)', () => {
    it('hides the exact address from an unmatched recipient but shows the area', async () => {
      const { service, statements } = createService();
      const result = await service.getListing(recipient, LISTING_ID);

      expect(result.privateLocation).toBeNull();
      expect(result.approxLocation).toEqual({ lat: 23.7463, lng: 90.3745 });
      expect(result.area.nameEn).toBe('Dhanmondi');
      expect(result.claimSummary).toBeNull();
      expect(statements().some((s) => s.includes('listing_private_locations'))).toBe(false);
    });

    it('hides the exact address while a claim is only pending', async () => {
      const { service } = createService({ claimStatuses: ['claimed'] });
      expect((await service.getListing(recipient, LISTING_ID)).privateLocation).toBeNull();
    });

    it('reveals the exact address to a recipient with an accepted claim', async () => {
      const { service } = createService({ claimStatuses: ['accepted'] });
      const result = await service.getListing(recipient, LISTING_ID);
      expect(result.privateLocation?.exactAddress).toBe('House 12, Road 5, Dhanmondi');
    });

    it('reveals the exact address and claim summary to the donor', async () => {
      const { service } = createService();
      const result = await service.getListing(donor, LISTING_ID);
      expect(result.privateLocation?.contactPhone).toBe('+8801711000000');
      expect(result.claimSummary).not.toBeNull();
      expect(result.viewer).toEqual({ isOwner: true, canManage: true });
    });

    it('returns 404 for a paused listing to a user without a claim', async () => {
      const { service } = createService({ listing: listingRow({ status: 'paused' }) });
      await expect(service.getListing(recipient, LISTING_ID)).rejects.toThrow(NotFoundException);
    });
  });

  describe('Edit & Cancel Rules (FR-18, Sec 6.2)', () => {
    it('lets the donor cancel an uncollected listing and notifies open claimants', async () => {
      const { service, statements, handler } = createService({
        cancelledClaims: [{ id: 'claim-1', recipient_id: recipient.id }],
      });
      await service.cancelListing(donor, LISTING_ID, { reason: 'Food spilled' }, null);

      expect(statements().some((s) => s.includes("SET status = 'cancelled'"))).toBe(true);
      const notify = handler.mock.calls.find((c) =>
        String(c[0]).includes('INSERT INTO public.notifications'),
      )!;
      expect((notify[1] as unknown[][])[0]).toEqual([recipient.id]);
      expect(statements().some((s) => s.includes('INSERT INTO public.audit_logs'))).toBe(false);
    });

    it('returns 409 Conflict when cancelling a listing with a collected claim', async () => {
      const { service, statements } = createService({ aggregates: { completed_claims: 1 } });
      await expect(service.cancelListing(donor, LISTING_ID, {}, null)).rejects.toThrow(
        ConflictException,
      );
      expect(statements().some((s) => s.includes("SET status = 'cancelled'"))).toBe(false);
    });

    it('returns 409 Conflict when editing an expired listing', async () => {
      const { service } = createService({ listing: listingRow({ status: 'expired' }) });
      await expect(
        service.updateListing(donor, LISTING_ID, { title: 'New title' }, null),
      ).rejects.toThrow(ConflictException);
    });

    it('rejects reducing quantity below already-accepted claims', async () => {
      const { service } = createService({ aggregates: { accepted_quantity: 12 } });
      await expect(
        service.updateListing(donor, LISTING_ID, { quantity: 10 }, null),
      ).rejects.toThrow(ConflictException);
    });

    it('recomputes remaining quantity and reopens a fully claimed listing', async () => {
      const { service, handler } = createService({
        listing: listingRow({ status: 'fully_claimed', remaining_quantity: 0 }),
        aggregates: { accepted_quantity: 12 },
      });
      await service.updateListing(donor, LISTING_ID, { quantity: 15 }, null);
      const update = handler.mock.calls.find((c) => String(c[0]).startsWith('UPDATE public.listings SET'))!;
      expect(update[1]).toEqual(expect.arrayContaining([15, 3, 'listed']));
    });

    it('forbids other users from editing, and audits admin edits', async () => {
      await expect(
        createService().service.updateListing(
          { ...donor, id: 'donor-2' },
          LISTING_ID,
          { title: 'Hijacked' },
          null,
        ),
      ).rejects.toThrow(ForbiddenException);

      const { service, statements } = createService();
      await service.updateListing(admin, LISTING_ID, { title: 'Moderated title' }, '10.0.0.1');
      expect(statements().some((s) => s.includes('INSERT INTO public.audit_logs'))).toBe(true);
    });

    it('toggles listed ↔ paused and refuses to pause a fully claimed listing', async () => {
      const listed = createService();
      await listed.service.togglePause(donor, LISTING_ID);
      expect(listed.handler.mock.calls.some((c) => (c[1] as unknown[])?.includes('paused'))).toBe(
        true,
      );

      const paused = createService({ listing: listingRow({ status: 'paused' }) });
      await paused.service.togglePause(donor, LISTING_ID);
      expect(paused.handler.mock.calls.some((c) => (c[1] as unknown[])?.includes('listed'))).toBe(
        true,
      );

      const full = createService({ listing: listingRow({ status: 'fully_claimed' }) });
      await expect(full.service.togglePause(donor, LISTING_ID)).rejects.toThrow(ConflictException);
    });
  });

  describe('Auto-Expiry Job (FR-19)', () => {
    it('expires due listings, expires their open claims and notifies donor and recipients', async () => {
      const handler = vi.fn(async (sql: string) => {
        if (sql.includes("SET status = 'expired'") && sql.includes('public.listings')) {
          return { rows: [{ id: LISTING_ID, donor_id: donor.id, title: 'Biryani' }] };
        }
        if (sql.includes('UPDATE public.claims')) {
          return { rows: [{ id: 'claim-1', recipient_id: recipient.id, listing_id: LISTING_ID }] };
        }
        return { rows: [] };
      });
      const db = {
        withTransaction: vi.fn(async (fn: (client: unknown) => unknown) => fn({ query: handler })),
      } as unknown as DatabaseService;

      const count = await new ListingsService(db, new ListingPhotosService(db), alertsMock()).processExpiredListings();

      expect(count).toBe(1);
      const sqls = handler.mock.calls.map((c) => String(c[0]));
      expect(sqls[0]).toContain("status IN ('listed', 'paused') AND expires_at <= NOW()");
      expect(sqls[0]).toContain('SKIP LOCKED');
      expect(sqls[1]).toContain("status IN ('claimed', 'accepted')");
      const notify = handler.mock.calls.find((c) => String(c[0]).includes('notifications'))!;
      expect((notify[1] as unknown[][])[0]).toEqual([donor.id, recipient.id]);
    });

    it('only returns listed, unexpired listings with quantity left from discover', async () => {
      const { db, statements } = createDb({ listing: null });
      await new ListingsService(db, new ListingPhotosService(db), alertsMock()).discoverListings({
        radiusKm: 10,
        sortBy: 'expires_at',
        page: 1,
        limit: 20,
      });
      const sql = statements()[0]!;
      expect(sql).toContain("l.status = 'listed'");
      expect(sql).toContain('l.expires_at > NOW()');
      expect(sql).toContain('l.remaining_quantity > 0');
      expect(sql).not.toContain('listing_private_locations');
    });
  });

  describe('Photo metadata stripping (FR-17, NFR-10)', () => {
    function jpegWithExif(orientation: number) {
      const tiff = Buffer.alloc(26);
      tiff.write('II', 0, 'latin1');
      tiff.writeUInt16LE(42, 2);
      tiff.writeUInt32LE(8, 4);
      tiff.writeUInt16LE(1, 8);
      tiff.writeUInt16LE(0x0112, 10);
      tiff.writeUInt16LE(3, 12);
      tiff.writeUInt32LE(1, 14);
      tiff.writeUInt16LE(orientation, 18);
      const payload = Buffer.concat([
        Buffer.from('Exif\0\0', 'latin1'),
        tiff,
        Buffer.from('GPS:23.7461,90.3742', 'latin1'),
      ]);
      const len = payload.length + 2;
      return Buffer.concat([
        Buffer.from([0xff, 0xd8, 0xff, 0xe1, len >> 8, len & 0xff]),
        payload,
        Buffer.from([0xff, 0xfe, 0x00, 0x06]),
        Buffer.from('cmnt', 'latin1'),
        Buffer.from([0xff, 0xda, 0x00, 0x02, 0x12, 0x34, 0xff, 0xd9]),
      ]);
    }

    it('removes EXIF/GPS and comments from JPEGs but keeps orientation', () => {
      const stripped = stripImageMetadata(jpegWithExif(6), 'image/jpeg')!;
      expect(stripped.includes('GPS:23.7461')).toBe(false);
      expect(stripped.includes('cmnt')).toBe(false);
      expect(stripped.includes(Buffer.from('Exif\0\0', 'latin1'))).toBe(true);
      expect(stripped.subarray(-8)).toEqual(Buffer.from([0xff, 0xda, 0x00, 0x02, 0x12, 0x34, 0xff, 0xd9]));
    });

    it('drops EXIF entirely when orientation is normal', () => {
      const stripped = stripImageMetadata(jpegWithExif(1), 'image/jpeg')!;
      expect(stripped.includes(Buffer.from('Exif', 'latin1'))).toBe(false);
    });

    it('removes eXIf and text chunks from PNGs', () => {
      const chunk = (type: string, data: Buffer) => {
        const header = Buffer.alloc(8);
        header.writeUInt32BE(data.length, 0);
        header.write(type, 4, 'latin1');
        return Buffer.concat([header, data, Buffer.alloc(4)]);
      };
      const png = Buffer.concat([
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        chunk('IHDR', Buffer.alloc(13)),
        chunk('eXIf', Buffer.from('GPS secret')),
        chunk('tEXt', Buffer.from('Location\0Dhanmondi')),
        chunk('IDAT', Buffer.alloc(4)),
        chunk('IEND', Buffer.alloc(0)),
      ]);
      const stripped = stripImageMetadata(png, 'image/png')!;
      expect(stripped.includes('GPS secret')).toBe(false);
      expect(stripped.includes('Dhanmondi')).toBe(false);
      expect(stripped.includes('IDAT')).toBe(true);
    });

    it('rejects malformed images', () => {
      expect(stripImageMetadata(Buffer.from([0xff, 0xd8, 0x00]), 'image/jpeg')).toBeNull();
    });

    it('rejects non-image uploads by magic bytes', async () => {
      const { db } = createDb();
      await expect(
        new ListingPhotosService(db).uploadPhotos(donor.id, [
          { fileName: 'evil.jpg', buffer: Buffer.from('MZ executable') },
        ]),
      ).rejects.toThrow(BadRequestException);
    });
  });

  describe('Migration 0004 RLS Verification (Sec 8.3, NFR-12)', () => {
    const sql = fs.readFileSync(
      path.resolve(__dirname, '../../../supabase/migrations/0004_listings_and_locations.sql'),
      'utf8',
    );

    it('enables RLS on every new table', () => {
      for (const table of [
        'listings',
        'listing_private_locations',
        'recurring_listing_schedules',
        'claims',
      ]) {
        expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      }
    });

    it('limits exact locations to the donor, accepted claimants and admins', () => {
      const policy = sql.slice(sql.indexOf('ON public.listing_private_locations\n  FOR SELECT'));
      expect(policy).toContain('public.is_listing_donor(listing_id)');
      expect(policy).toContain("ARRAY['accepted', 'collected', 'closed']::public.claim_status[]");
      expect(policy).toContain('public.is_admin()');
    });

    it('defines no client write policies on listing tables', () => {
      expect(sql).not.toMatch(/FOR (INSERT|UPDATE|DELETE|ALL)/);
    });

    it('enforces food-safety rules in the database as well', () => {
      expect(sql).toContain('CHECK (safety_confirmed = TRUE)');
      expect(sql).toContain('pickup_window_end <= expires_at');
      expect(sql).toContain('array_length(photos, 1) <= 5');
    });
  });
});

import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  type HttpException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { createClaimSchema, discoverListingsQuerySchema } from '@shareplate/validations';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  generateHandoverCode,
  hashHandoverCode,
  verifyHandoverCode,
} from '../src/common/utils/handover-code.util';
import { DatabaseService } from '../src/database/database.service';
import { ClaimsService } from '../src/modules/claims/claims.service';
import { ImpactService } from '../src/modules/impact/impact.service';
import { SearchAlertsService } from '../src/modules/search-alerts/search-alerts.service';

const LISTING_ID = '55555555-5555-4555-8555-555555555555';
const CLAIM_ID = '66666666-6666-4666-8666-666666666666';
const ORG_ID = '77777777-7777-4777-8777-777777777777';

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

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
  organizationId: ORG_ID,
  organizationVerificationStatus: 'approved',
};

interface FakeState {
  listing: Record<string, unknown>;
  claim: Record<string, unknown>;
  hasAcceptedClaim?: boolean;
  insertError?: { code: string };
  otherPendingClaims?: { id: string; recipient_id: string }[];
}

function fakeListing(overrides: Record<string, unknown> = {}) {
  return {
    id: LISTING_ID,
    donor_id: donor.id,
    title: 'Biryani',
    status: 'listed',
    quantity: 20,
    remaining_quantity: 20,
    unit_code: 'portions',
    expires_at: inHours(4),
    pickup_window_start: inHours(0),
    pickup_window_end: inHours(3),
    auto_accept_first_claim: false,
    ...overrides,
  };
}

function fakeClaim(overrides: Record<string, unknown> = {}) {
  return {
    id: CLAIM_ID,
    listing_id: LISTING_ID,
    recipient_id: recipient.id,
    quantity: 8,
    status: 'claimed',
    decline_or_cancel_reason: null,
    organization_name: 'Asha Shelter',
    ...overrides,
  };
}

/** A fake database that answers the claims service's statements and records them. */
function createDb(state: FakeState) {
  const handler = vi.fn(async (sql: string, params: unknown[] = []) => {
    if (sql.includes('FROM public.listings l') && sql.includes('FOR UPDATE OF l')) {
      return { rows: [state.listing] };
    }
    if (sql.includes('FOR UPDATE OF c')) return { rows: [state.claim] };
    if (sql.includes('SELECT listing_id FROM public.claims')) return { rows: [{ listing_id: LISTING_ID }] };
    if (sql.includes('INSERT INTO public.claims')) {
      if (state.insertError) throw Object.assign(new Error('duplicate'), state.insertError);
      return { rows: [{ id: CLAIM_ID }] };
    }
    if (sql.includes("status IN ('accepted', 'collected', 'closed')") && sql.includes('LIMIT 1')) {
      return { rows: state.hasAcceptedClaim ? [{ '?column?': 1 }] : [] };
    }
    if (sql.includes("decline_or_cancel_reason = 'fully_claimed'")) {
      return { rows: state.otherPendingClaims ?? [] };
    }
    if (sql.includes('WHERE c.id = $1')) {
      return { rows: [claimRow(params[0] as string)] };
    }
    return { rows: [], rowCount: 1 };
  });
  const db = {
    query: handler,
    withTransaction: vi.fn(async (fn: (client: unknown) => unknown) => fn({ query: handler })),
  } as unknown as DatabaseService;
  const statements = () => handler.mock.calls.map((c) => ({ sql: String(c[0]), params: c[1] as unknown[] }));
  return { db, handler, statements };
}

function claimRow(id: string) {
  return {
    id,
    listing_id: LISTING_ID,
    recipient_id: recipient.id,
    organization_id: ORG_ID,
    organization_name: 'Asha Shelter',
    organization_verified: true,
    quantity: 8,
    status: 'claimed',
    listing_title: 'Biryani',
    listing_status: 'listed',
    listing_quantity: 20,
    listing_remaining_quantity: 20,
    listing_photo: null,
    listing_pickup_window_start: inHours(0),
    listing_pickup_window_end: inHours(3),
    listing_expires_at: inHours(4),
    donor_id: donor.id,
    donor_name: 'Kacchi Bhai',
    unit_id: 'unit-1',
    unit_code: 'portions',
    unit_name_en: 'Portions',
    unit_name_bn: 'প্লেট',
    area_id: 'area-1',
    area_name_en: 'Dhanmondi',
    area_name_bn: 'ধানমন্ডি',
    created_at: inHours(0),
    updated_at: inHours(0),
  };
}

const claimInput = (overrides: Record<string, unknown> = {}) =>
  createClaimSchema.parse({
    listingId: LISTING_ID,
    quantity: 8,
    collectorName: 'Rahim',
    collectorPhone: '+8801711111111',
    estimatedArrivalAt: inHours(1),
    ...overrides,
  });

function errorCode(error: unknown) {
  return ((error as HttpException).getResponse() as { errorCode: string }).errorCode;
}

describe('Spec 05: Discovery & Claiming Tests', () => {
  describe('Claim submission (FR-11, FR-24, Sec 6.2)', () => {
    it('creates a pending claim and notifies the donor', async () => {
      const { db, statements } = createDb({ listing: fakeListing(), claim: fakeClaim() });
      const result = await new ClaimsService(db, new ImpactService(db)).createClaim(recipient, claimInput());

      expect(result.status).toBe('claimed');
      const notify = statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect((notify.params[0] as string[])[0]).toBe(donor.id);
      expect(notify.params[1]).toEqual(['claim_received']);
      expect(statements().some((s) => s.sql.includes('claim_handover_secrets'))).toBe(false);
    });

    it.each([
      ['paused', { status: 'paused' }],
      ['fully claimed', { status: 'fully_claimed', remaining_quantity: 0 }],
      ['expired by time', { expires_at: inHours(-0.1), pickup_window_end: inHours(-0.2), pickup_window_start: inHours(-1) }],
    ])('rejects claims on a %s listing with 409 LISTING_NOT_AVAILABLE', async (_label, overrides) => {
      const { db } = createDb({ listing: fakeListing(overrides), claim: fakeClaim() });
      const error = await new ClaimsService(db, new ImpactService(db)).createClaim(recipient, claimInput()).catch((e) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(errorCode(error)).toBe('LISTING_NOT_AVAILABLE');
    });

    it('rejects a claim above the remaining quantity', async () => {
      const { db } = createDb({ listing: fakeListing({ remaining_quantity: 5 }), claim: fakeClaim() });
      const error = await new ClaimsService(db, new ImpactService(db)).createClaim(recipient, claimInput()).catch((e) => e);
      expect(errorCode(error)).toBe('INSUFFICIENT_REMAINING_QUANTITY');
    });

    it('rejects a pickup time outside the pickup window', async () => {
      const { db } = createDb({ listing: fakeListing(), claim: fakeClaim() });
      await expect(
        new ClaimsService(db, new ImpactService(db)).createClaim(recipient, claimInput({ estimatedArrivalAt: inHours(3.5) })),
      ).rejects.toThrow(BadRequestException);
    });

    it('maps a second open claim by the same recipient to 409', async () => {
      const { db } = createDb({ listing: fakeListing(), claim: fakeClaim(), insertError: { code: '23505' } });
      await expect(new ClaimsService(db, new ImpactService(db)).createClaim(recipient, claimInput())).rejects.toThrow(
        ConflictException,
      );
    });

    it('refuses callers without a verified organization', async () => {
      const { db } = createDb({ listing: fakeListing(), claim: fakeClaim() });
      const error = await new ClaimsService(db, new ImpactService(db))
        .createClaim({ ...recipient, organizationId: null }, claimInput())
        .catch((e) => e);
      expect(error).toBeInstanceOf(ForbiddenException);
      expect(errorCode(error)).toBe('RECIPIENT_NOT_VERIFIED');
    });
  });

  describe('Auto-accept (FR-25)', () => {
    it('accepts the first claim immediately and deducts the quantity', async () => {
      const { db, statements } = createDb({
        listing: fakeListing({ auto_accept_first_claim: true }),
        claim: fakeClaim(),
      });
      await new ClaimsService(db, new ImpactService(db)).createClaim(recipient, claimInput());

      const deduct = statements().find((s) => s.sql.includes('SET remaining_quantity = $2'))!;
      expect(deduct.params).toEqual([LISTING_ID, 12]);
      expect(statements().some((s) => s.sql.includes("SET status = 'accepted'"))).toBe(true);
    });

    it('leaves later claims pending once one has been accepted', async () => {
      const { db, statements } = createDb({
        listing: fakeListing({ auto_accept_first_claim: true }),
        claim: fakeClaim(),
        hasAcceptedClaim: true,
      });
      await new ClaimsService(db, new ImpactService(db)).createClaim(recipient, claimInput());
      expect(statements().some((s) => s.sql.includes("SET status = 'accepted'"))).toBe(false);
    });
  });

  describe('Acceptance transaction (FR-25, FR-26, Sec 8.3)', () => {
    it('locks the listing, deducts quantity and issues a hashed one-time handover code', async () => {
      const { db, statements } = createDb({ listing: fakeListing(), claim: fakeClaim() });
      await new ClaimsService(db, new ImpactService(db)).acceptClaim(donor, CLAIM_ID);

      const sqls = statements().map((s) => s.sql);
      const lockIdx = sqls.findIndex((s) => s.includes('FOR UPDATE OF l'));
      const deductIdx = sqls.findIndex((s) => s.includes('SET remaining_quantity = $2'));
      expect(lockIdx).toBeGreaterThanOrEqual(0);
      expect(lockIdx).toBeLessThan(deductIdx);
      expect(statements()[deductIdx]!.params).toEqual([LISTING_ID, 12]);

      const accepted = statements().find((s) => s.sql.includes("SET status = 'accepted'"))!;
      const secret = statements().find((s) => s.sql.includes('INSERT INTO public.claim_handover_secrets'))!;
      const code = secret.params[2] as string;
      const hash = accepted.params[1] as string;
      expect(code).toMatch(/^\d{6}$/);
      expect(hash).not.toContain(code);
      expect(await verifyHandoverCode(code, hash)).toBe(true);
    });

    it('marks the listing fully claimed and declines other pending claims at zero', async () => {
      const { db, statements } = createDb({
        listing: fakeListing({ remaining_quantity: 8 }),
        claim: fakeClaim(),
        otherPendingClaims: [{ id: 'claim-b', recipient_id: 'recipient-2' }],
      });
      await new ClaimsService(db, new ImpactService(db)).acceptClaim(donor, CLAIM_ID);

      expect(statements().find((s) => s.sql.includes('SET remaining_quantity = $2'))!.params).toEqual([
        LISTING_ID,
        0,
      ]);
      const notify = statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual([recipient.id, 'recipient-2']);
      expect(notify.params[1]).toEqual(['claim_accepted', 'claim_declined']);
    });

    it('answers the losing concurrent accept with 409 INSUFFICIENT_REMAINING_QUANTITY', async () => {
      // The winner left the listing fully claimed and auto-declined this claim
      const { db } = createDb({
        listing: fakeListing({ status: 'fully_claimed', remaining_quantity: 0 }),
        claim: fakeClaim({ status: 'declined', decline_or_cancel_reason: 'fully_claimed' }),
      });
      const error = await new ClaimsService(db, new ImpactService(db)).acceptClaim(donor, CLAIM_ID).catch((e) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(errorCode(error)).toBe('INSUFFICIENT_REMAINING_QUANTITY');
    });

    it('only lets the listing donor accept', async () => {
      const { db } = createDb({ listing: fakeListing(), claim: fakeClaim() });
      await expect(
        new ClaimsService(db, new ImpactService(db)).acceptClaim({ ...donor, id: 'donor-2' }, CLAIM_ID),
      ).rejects.toThrow(ForbiddenException);
    });

    it('cannot accept a claim twice', async () => {
      const { db } = createDb({ listing: fakeListing(), claim: fakeClaim({ status: 'accepted' }) });
      await expect(new ClaimsService(db, new ImpactService(db)).acceptClaim(donor, CLAIM_ID)).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('Decline & cancellation (FR-25, FR-27)', () => {
    it('restores quantity and reopens a fully claimed listing when an accepted claim is cancelled', async () => {
      const { db, statements } = createDb({
        listing: fakeListing({ status: 'fully_claimed', remaining_quantity: 0, quantity: 10 }),
        claim: fakeClaim({ status: 'accepted', quantity: 10 }),
      });
      await new ClaimsService(db, new ImpactService(db)).cancelClaim(recipient, CLAIM_ID, {});

      const restore = statements().find((s) => s.sql.includes('SET remaining_quantity = $2,\n'))!;
      expect(restore.params).toEqual([LISTING_ID, 10, true]);
      const notify = statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual([donor.id]);
    });

    it('does not touch the listing when a pending claim is cancelled', async () => {
      const { db, statements } = createDb({ listing: fakeListing(), claim: fakeClaim() });
      await new ClaimsService(db, new ImpactService(db)).cancelClaim(recipient, CLAIM_ID, { reason: 'No vehicle' });
      expect(statements().some((s) => s.sql.includes('UPDATE public.listings'))).toBe(false);
    });

    it('lets the donor cancel too, but nobody else', async () => {
      const ok = createDb({ listing: fakeListing(), claim: fakeClaim() });
      await new ClaimsService(ok.db).cancelClaim(donor, CLAIM_ID, {});
      const notify = ok.statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual([recipient.id]);

      const denied = createDb({ listing: fakeListing(), claim: fakeClaim() });
      await expect(
        new ClaimsService(denied.db).cancelClaim({ ...recipient, id: 'recipient-9' }, CLAIM_ID, {}),
      ).rejects.toThrow(ForbiddenException);
    });

    it('declines a pending claim with the reason and rejects declining twice', async () => {
      const { db, statements } = createDb({ listing: fakeListing(), claim: fakeClaim() });
      await new ClaimsService(db, new ImpactService(db)).declineClaim(donor, CLAIM_ID, { reason: 'Reserved' });
      expect(statements().find((s) => s.sql.includes("SET status = 'declined'"))!.params).toEqual([
        CLAIM_ID,
        'Reserved',
      ]);

      const again = createDb({ listing: fakeListing(), claim: fakeClaim({ status: 'declined' }) });
      await expect(new ClaimsService(again.db).declineClaim(donor, CLAIM_ID, {})).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('Handover codes (FR-34)', () => {
    it('generates 6-digit codes and verifies only the right one', async () => {
      const code = generateHandoverCode();
      expect(code).toMatch(/^\d{6}$/);
      const hash = await hashHandoverCode(code);
      expect(hash).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{64}$/);
      expect(await verifyHandoverCode(code, hash)).toBe(true);
      expect(await verifyHandoverCode(code === '000000' ? '000001' : '000000', hash)).toBe(false);
      expect(await hashHandoverCode(code)).not.toBe(hash);
    });
  });

  describe('Discovery query (FR-22, FR-23)', () => {
    it('parses filters from query strings', () => {
      const parsed = discoverListingsQuerySchema.parse({
        lat: '23.74',
        lng: '90.37',
        radiusKm: '5',
        dietaryTags: 'halal,vegan',
        excludeAllergens: '11111111-1111-4111-8111-111111111111',
        pickupBefore: '2030-01-01T10:00:00Z',
        sortBy: 'distance',
      });
      expect(parsed).toMatchObject({
        lat: 23.74,
        radiusKm: 5,
        dietaryTags: ['halal', 'vegan'],
        excludeAllergens: ['11111111-1111-4111-8111-111111111111'],
      });
      expect(discoverListingsQuerySchema.safeParse({ excludeAllergens: 'nuts' }).success).toBe(false);
    });
  });

  describe('Saved search alerts (FR-28)', () => {
    it('matches category, dietary tags, quantity and distance, one notification per recipient', async () => {
      const query = vi.fn().mockResolvedValue({ rowCount: 2, rows: [] });
      const count = await new SearchAlertsService({ query } as unknown as DatabaseService).notifyMatchingAlerts(
        LISTING_ID,
      );
      expect(count).toBe(2);
      const sql = String(query.mock.calls[0]![0]);
      expect(sql).toContain('DISTINCT ON (s.recipient_id)');
      expect(sql).toContain('l.category_id = ANY(s.category_ids)');
      expect(sql).toContain('s.dietary_tags <@ l.dietary_tags');
      expect(sql).toContain('ST_DWithin(s.center_location, l.approx_location');
      expect(sql).toContain('s.recipient_id <> l.donor_id');
    });

    it('never fails publishing when matching fails', async () => {
      const query = vi.fn().mockRejectedValue(new Error('db down'));
      await expect(
        new SearchAlertsService({ query } as unknown as DatabaseService).notifyMatchingAlerts(LISTING_ID),
      ).resolves.toBe(0);
    });
  });

  describe('Migration 0005 verification (FR-34, NFR-02, NFR-12)', () => {
    const sql = fs.readFileSync(
      path.resolve(__dirname, '../../../supabase/migrations/0005_claims_and_search_alerts.sql'),
      'utf8',
    );

    it('hides the handover hash and plaintext code from donors', () => {
      expect(sql).toContain('REVOKE SELECT ON public.claims FROM anon, authenticated');
      const grant = sql.slice(sql.indexOf('GRANT SELECT ('), sql.indexOf('ON public.claims TO authenticated'));
      expect(grant).not.toContain('handover_code_hash');
      expect(sql).toMatch(/ON public\.claim_handover_secrets\s+FOR SELECT\s+TO authenticated\s+USING \(recipient_id = auth\.uid\(\)\)/);
    });

    it('allows one open claim per recipient and listing', () => {
      expect(sql).toContain("WHERE status IN ('claimed', 'accepted')");
      expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS uq_claims_open_per_recipient');
    });

    it('indexes discoverable listings and publishes claims/listings to Realtime', () => {
      expect(sql).toContain("USING GIST(approx_location) WHERE status = 'listed'");
      expect(sql).toContain("ARRAY['claims', 'listings']");
    });

    it('enables RLS with owner-only search alert policies', () => {
      expect(sql).toContain('ALTER TABLE public.saved_search_alerts ENABLE ROW LEVEL SECURITY');
      expect(sql.match(/recipient_id = auth\.uid\(\)/g)?.length).toBeGreaterThanOrEqual(5);
    });
  });
});

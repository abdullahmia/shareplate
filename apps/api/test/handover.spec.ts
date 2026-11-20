import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { updatePickupArrangementSchema } from '@shareplate/validations';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { hashHandoverCode } from '../src/common/utils/handover-code.util';
import { DatabaseService } from '../src/database/database.service';
import { ClaimsService } from '../src/modules/claims/claims.service';
import { ImpactService } from '../src/modules/impact/impact.service';
import { RatingsService } from '../src/modules/ratings/ratings.service';

const LISTING_ID = '55555555-5555-4555-8555-555555555555';
const CLAIM_ID = '66666666-6666-4666-8666-666666666666';
const ORG_ID = '77777777-7777-4777-8777-777777777777';
const CODE = '482910';

const inHours = (hours: number) => new Date(Date.now() + hours * 3_600_000).toISOString();

const donor: AuthenticatedUser = { id: 'donor-1', name: 'Kacchi Bhai', role: 'donor', status: 'active', language: 'en' };
const recipient: AuthenticatedUser = {
  id: 'recipient-1',
  name: 'Asha Shelter',
  role: 'recipient',
  status: 'active',
  language: 'en',
  organizationId: ORG_ID,
  organizationVerificationStatus: 'approved',
};
const stranger: AuthenticatedUser = { ...recipient, id: 'recipient-2' };

let codeHash: string;
beforeAll(async () => {
  codeHash = await hashHandoverCode(CODE);
});

interface FakeState {
  claimStatus: string;
  failedAttempts?: number;
  codeUsedAt?: string | null;
  listing?: Record<string, unknown>;
  viewerRating?: Record<string, unknown> | null;
  ratingInsertError?: { code: string };
  missed?: { listings: Record<string, unknown>[]; claims: Record<string, unknown>[]; restored: string[] };
}

function listingRow(overrides: Record<string, unknown> = {}) {
  return {
    id: LISTING_ID,
    donor_id: donor.id,
    title: 'Biryani',
    status: 'fully_claimed',
    quantity: 20,
    remaining_quantity: 0,
    unit_code: 'portions',
    expires_at: inHours(4),
    pickup_window_start: inHours(0),
    pickup_window_end: inHours(3),
    auto_accept_first_claim: false,
    ...overrides,
  };
}

function claimRow(status: string) {
  return {
    id: CLAIM_ID,
    listing_id: LISTING_ID,
    recipient_id: recipient.id,
    organization_id: ORG_ID,
    organization_name: 'Asha Shelter',
    organization_verified: true,
    quantity: 8,
    status,
    collector_name: 'Rahim',
    collector_phone: '+8801711111111',
    estimated_arrival_at: inHours(1),
    listing_title: 'Biryani',
    listing_status: 'fully_claimed',
    listing_quantity: 20,
    listing_remaining_quantity: 0,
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
    created_at: inHours(-1),
    updated_at: inHours(-1),
  };
}

/** A fake database answering the handover statements; records every call. */
function createDb(state: FakeState) {
  const handler = vi.fn(async (sql: string, _params: unknown[] = []) => {
    if (sql.includes('FROM public.listings l') && sql.includes('FOR UPDATE OF l SKIP LOCKED')) {
      return { rows: state.missed?.listings ?? [] };
    }
    if (sql.includes('FOR UPDATE OF l')) return { rows: [listingRow(state.listing)] };
    if (sql.includes('FOR UPDATE OF c')) {
      return {
        rows: [
          {
            id: CLAIM_ID,
            listing_id: LISTING_ID,
            recipient_id: recipient.id,
            quantity: 8,
            status: state.claimStatus,
            decline_or_cancel_reason: null,
            organization_name: 'Asha Shelter',
            handover_code_hash: codeHash,
            handover_code_used_at: state.codeUsedAt ?? null,
          },
        ],
      };
    }
    if (sql.includes('SELECT listing_id FROM public.claims')) return { rows: [{ listing_id: LISTING_ID }] };
    if (sql.includes('FROM public.claim_handover_secrets')) {
      return { rows: [{ code_plain: CODE, failed_attempts: state.failedAttempts ?? 0, used_at: null }] };
    }
    if (sql.includes('FROM public.listing_private_locations')) {
      return {
        rows: [
          {
            exact_address: 'House 7, Road 9, Dhanmondi',
            lat: 23.7461,
            lng: 90.3742,
            pickup_instructions: 'Ring the bell',
            contact_phone: '+8801811111111',
          },
        ],
      };
    }
    if (sql.includes('FROM public.ratings')) return { rows: state.viewerRating ? [state.viewerRating] : [] };
    if (sql.includes('mu.meals_per_unit::text AS meals_per_unit')) {
      return {
        rows: [
          {
            claim_id: CLAIM_ID,
            listing_id: LISTING_ID,
            donor_id: donor.id,
            donor_org_id: null,
            recipient_id: recipient.id,
            recipient_org_id: ORG_ID,
            category_id: 'category-1',
            area_id: 'area-1',
            quantity: '8.00',
            unit_id: 'unit-1',
            meals_per_unit: '1.0000',
            kg_per_unit: '0.4000',
          },
        ],
      };
    }
    if (sql.includes("decline_or_cancel_reason = 'missed_pickup_window'")) {
      return { rows: state.missed?.claims ?? [] };
    }
    if (sql.includes('LEAST(l.quantity')) {
      return { rows: (state.missed?.restored ?? []).map((id) => ({ id })) };
    }
    if (sql.includes('SELECT c.status, c.recipient_id, l.donor_id')) {
      return { rows: [{ status: state.claimStatus, recipient_id: recipient.id, donor_id: donor.id }] };
    }
    if (sql.includes('INSERT INTO public.ratings')) {
      if (state.ratingInsertError) throw Object.assign(new Error('duplicate'), state.ratingInsertError);
      return {
        rows: [
          {
            id: 'rating-1',
            claim_id: CLAIM_ID,
            rater_id: donor.id,
            rated_user_id: recipient.id,
            score: 5,
            comment: null,
            created_at: inHours(0),
          },
        ],
      };
    }
    if (sql.includes('WHERE c.id = $1')) return { rows: [claimRow(state.claimStatus)] };
    return { rows: [], rowCount: 1 };
  });
  const db = {
    query: handler,
    withTransaction: vi.fn(async (fn: (client: unknown) => unknown) => fn({ query: handler })),
  } as unknown as DatabaseService;
  const statements = () => handler.mock.calls.map((c) => ({ sql: String(c[0]), params: c[1] as unknown[] }));
  const service = new ClaimsService(db, new ImpactService(db));
  return { db, service, statements };
}

function errorCode(error: unknown) {
  return ((error as HttpException).getResponse() as { errorCode: string }).errorCode;
}

const arrangement = (estimatedArrivalAt: string) =>
  updatePickupArrangementSchema.parse({
    collectorName: 'Karim Mia',
    collectorPhone: '+8801722222222',
    estimatedArrivalAt,
  });

describe('Spec 06: Pickup & Handover Tests', () => {
  describe('Address reveal security (FR-35, FR-34)', () => {
    it('returns 403 while the claim is still pending', async () => {
      const { service } = createDb({ claimStatus: 'claimed' });
      await expect(service.getHandoverDetails(recipient, CLAIM_ID)).rejects.toThrow(ForbiddenException);
    });

    it('reveals the exact address, pin, phone and code to the recipient once accepted', async () => {
      const { service } = createDb({ claimStatus: 'accepted' });
      const details = await service.getHandoverDetails(recipient, CLAIM_ID);
      expect(details.viewerRole).toBe('recipient');
      expect(details.pickup).toEqual({
        exactAddress: 'House 7, Road 9, Dhanmondi',
        lat: 23.7461,
        lng: 90.3742,
        pickupInstructions: 'Ring the bell',
        contactPhone: '+8801811111111',
      });
      expect(details.handoverCode).toBe(CODE);
      expect(details.handover).toMatchObject({ attemptsRemaining: 5, locked: false });
    });

    it('never returns the handover code to the donor', async () => {
      const { service } = createDb({ claimStatus: 'accepted' });
      const details = await service.getHandoverDetails(donor, CLAIM_ID);
      expect(details.viewerRole).toBe('donor');
      expect(details.pickup?.exactAddress).toBe('House 7, Road 9, Dhanmondi');
      expect(details.handoverCode).toBeNull();
    });

    it('hides the code once the handover is closed and offers a rating', async () => {
      const { service } = createDb({ claimStatus: 'closed' });
      const details = await service.getHandoverDetails(recipient, CLAIM_ID);
      expect(details.handoverCode).toBeNull();
      expect(details.rating).toEqual({ canRate: true, viewerRating: null });
    });

    it('rejects anyone who is not a party to the claim', async () => {
      const { service } = createDb({ claimStatus: 'accepted' });
      await expect(service.getHandoverDetails(stranger, CLAIM_ID)).rejects.toThrow(ForbiddenException);
      await expect(service.getClaimForUser(stranger, CLAIM_ID)).rejects.toThrow(ForbiddenException);
    });
  });

  describe('Collector arrangement (FR-29)', () => {
    it('rejects a pickup time outside the pickup window with 400', async () => {
      const { service, statements } = createDb({ claimStatus: 'accepted' });
      await expect(
        service.updatePickupArrangement(recipient, CLAIM_ID, arrangement(inHours(3.5))),
      ).rejects.toThrow(BadRequestException);
      expect(statements().some((s) => s.sql.includes('SET collector_name'))).toBe(false);
    });

    it('updates the collector and tells the donor', async () => {
      const { service, statements } = createDb({ claimStatus: 'accepted' });
      await service.updatePickupArrangement(recipient, CLAIM_ID, arrangement(inHours(2)));
      const update = statements().find((s) => s.sql.includes('SET collector_name'))!;
      expect(update.params.slice(0, 3)).toEqual([CLAIM_ID, 'Karim Mia', '+8801722222222']);
      const notify = statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual([donor.id]);
      expect(notify.params[1]).toEqual(['pickup_updated']);
    });

    it('only lets the claiming recipient arrange the pickup', async () => {
      const { service } = createDb({ claimStatus: 'accepted' });
      await expect(
        service.updatePickupArrangement(stranger, CLAIM_ID, arrangement(inHours(2))),
      ).rejects.toThrow(ForbiddenException);
    });

    it('refuses to change a closed claim', async () => {
      const { service } = createDb({ claimStatus: 'closed' });
      await expect(
        service.updatePickupArrangement(recipient, CLAIM_ID, arrangement(inHours(2))),
      ).rejects.toThrow(ConflictException);
    });
  });

  describe('Handover code verification (FR-34, Sec 6.2)', () => {
    it('rejects a wrong code with 400, counts the attempt and keeps the claim accepted', async () => {
      const { service, statements } = createDb({ claimStatus: 'accepted', failedAttempts: 1 });
      const error = await service.confirmHandover(donor, CLAIM_ID, { handoverCode: '000000' }).catch((e) => e);

      expect(error).toBeInstanceOf(BadRequestException);
      expect(errorCode(error)).toBe('INVALID_HANDOVER_CODE');
      expect(error.getResponse().message).toBe('Incorrect handover code. 3 attempts left.');
      expect(statements().some((s) => s.sql.includes('failed_attempts = failed_attempts + 1'))).toBe(true);
      expect(statements().some((s) => s.sql.includes("SET status = 'closed'"))).toBe(false);
    });

    it('closes the claim, records impact and notifies both parties on the right code', async () => {
      const { service, statements } = createDb({ claimStatus: 'accepted' });
      await service.confirmHandover(donor, CLAIM_ID, { handoverCode: CODE });

      const sql = statements().map((s) => s.sql);
      const close = sql.find((s) => s.includes("SET status = 'closed', collected_at = NOW()"))!;
      expect(close).toContain('closed_at = NOW()');
      expect(close).toContain('handover_code_used_at = NOW()');
      expect(sql.some((s) => s.includes('claim_handover_secrets SET used_at = NOW()'))).toBe(true);
      const ledger = statements().find((s) => s.sql.includes('INSERT INTO public.handover_ledger'))!;
      // 8 portions at 1 meal / 0.4 kg each (FR-48, FR-50)
      expect(ledger.params.slice(-2)).toEqual([8, 3.2]);
      expect(sql.some((s) => s.includes("l.status = 'fully_claimed'") && s.includes("SET status = 'closed'"))).toBe(true);

      const notify = statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual([recipient.id, donor.id]);
      expect((notify.params[4] as string[])[1]).toContain('about 8 meals');
      expect(notify.params[1]).toEqual(['handover_completed', 'handover_completed']);
    });

    it('returns 409 HANDOVER_CODE_ALREADY_USED for a second submission', async () => {
      const { service } = createDb({ claimStatus: 'closed', codeUsedAt: inHours(-0.1) });
      const error = await service.confirmHandover(donor, CLAIM_ID, { handoverCode: CODE }).catch((e) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(errorCode(error)).toBe('HANDOVER_CODE_ALREADY_USED');
    });

    it('locks confirmation on the fifth wrong code and afterwards', async () => {
      const last = createDb({ claimStatus: 'accepted', failedAttempts: 4 });
      const fifth = await last.service.confirmHandover(donor, CLAIM_ID, { handoverCode: '000000' }).catch((e) => e);
      expect(fifth.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(last.statements().some((s) => s.sql.includes('failed_attempts = failed_attempts + 1'))).toBe(true);

      const locked = createDb({ claimStatus: 'accepted', failedAttempts: 5 });
      const error = await locked.service.confirmHandover(donor, CLAIM_ID, { handoverCode: CODE }).catch((e) => e);
      expect(error.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
      expect(locked.statements().some((s) => s.sql.includes("SET status = 'closed'"))).toBe(false);
    });

    it('only lets the listing donor confirm', async () => {
      const { service } = createDb({ claimStatus: 'accepted' });
      await expect(service.confirmHandover(recipient, CLAIM_ID, { handoverCode: CODE })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('refuses to confirm a claim that was never accepted', async () => {
      const { service } = createDb({ claimStatus: 'claimed' });
      await expect(service.confirmHandover(donor, CLAIM_ID, { handoverCode: CODE })).rejects.toThrow(
        ConflictException,
      );
    });
  });

  describe('Missed pickup window (Sec 7.2)', () => {
    it('cancels overdue accepted claims, returns the quantity and notifies both parties', async () => {
      const OTHER = '88888888-8888-4888-8888-888888888888';
      const { service, statements } = createDb({
        claimStatus: 'accepted',
        missed: {
          listings: [{ id: LISTING_ID, donor_id: donor.id, title: 'Biryani', unit_code: 'portions', expires_at: inHours(2) }],
          claims: [
            { id: CLAIM_ID, listing_id: LISTING_ID, recipient_id: recipient.id, quantity: 8, organization_name: 'Asha Shelter' },
            { id: OTHER, listing_id: LISTING_ID, recipient_id: stranger.id, quantity: 4.5, organization_name: 'Hope Home' },
          ],
          restored: [LISTING_ID],
        },
      });

      expect(await service.processMissedPickups()).toBe(2);

      const due = statements().find((s) => s.sql.includes('FOR UPDATE OF l SKIP LOCKED'))!;
      expect(due.params[0]).toBe(30);
      const restore = statements().find((s) => s.sql.includes('LEAST(l.quantity'))!;
      expect(restore.params).toEqual([[LISTING_ID], [12.5]]);
      expect(restore.sql).toContain('l.expires_at > NOW()');

      const notify = statements().find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual([recipient.id, donor.id, stranger.id, donor.id]);
      expect((notify.params[4] as string[])[1]).toContain('quantity returned to your listing');
    });

    it('does nothing when no pickup is overdue', async () => {
      const { service, statements } = createDb({ claimStatus: 'accepted' });
      expect(await service.processMissedPickups()).toBe(0);
      expect(statements().some((s) => s.sql.includes('missed_pickup_window'))).toBe(false);
    });
  });

  describe('Ratings after a closed handover (FR-43, Sec 6.2)', () => {
    it('rates the counterparty of a closed handover', async () => {
      const { db, statements } = createDb({ claimStatus: 'closed' });
      const rating = await new RatingsService(db).createRating(donor, CLAIM_ID, { score: 5 });
      expect(rating).toMatchObject({ ratedUserId: recipient.id, score: 5 });
      const insert = statements().find((s) => s.sql.includes('INSERT INTO public.ratings'))!;
      expect(insert.params.slice(0, 4)).toEqual([CLAIM_ID, donor.id, recipient.id, 5]);
    });

    it('rejects ratings before the handover is closed, by strangers, and twice', async () => {
      const open = createDb({ claimStatus: 'accepted' });
      await expect(new RatingsService(open.db).createRating(donor, CLAIM_ID, { score: 4 })).rejects.toThrow(
        BadRequestException,
      );
      const closed = createDb({ claimStatus: 'closed' });
      await expect(new RatingsService(closed.db).createRating(stranger, CLAIM_ID, { score: 4 })).rejects.toThrow(
        ForbiddenException,
      );
      const duplicate = createDb({ claimStatus: 'closed', ratingInsertError: { code: '23505' } });
      await expect(
        new RatingsService(duplicate.db).createRating(donor, CLAIM_ID, { score: 4 }),
      ).rejects.toThrow('You have already rated this handover');
    });
  });
});

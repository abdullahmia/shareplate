import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  type HttpException,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { createReportSchema, resolveReportSchema } from '@shareplate/validations';
import { describe, expect, it, vi } from 'vitest';
import { DatabaseService } from '../src/database/database.service';
import { ReportsService } from '../src/modules/reports/reports.service';
import { UsersService } from '../src/modules/users/users.service';

const REPORT_ID = '99999999-9999-4999-8999-999999999999';
const CLAIM_ID = '66666666-6666-4666-8666-666666666666';
const LISTING_ID = '55555555-5555-4555-8555-555555555555';
const DONOR_ID = '11111111-1111-4111-8111-111111111111';
const RECIPIENT_ID = '22222222-2222-4222-8222-222222222222';
const PHOTO = `${RECIPIENT_ID}/33333333-3333-4333-8333-333333333333.jpg`;

const recipient: AuthenticatedUser = { id: RECIPIENT_ID, name: 'Asha', role: 'recipient', status: 'active', language: 'en' };
const donor: AuthenticatedUser = { id: DONOR_ID, name: 'Kacchi Bhai', role: 'donor', status: 'active', language: 'en' };
const admin: AuthenticatedUser = { id: '44444444-4444-4444-8444-444444444444', name: 'Admin', role: 'admin', status: 'active', language: 'en' };

function errorCode(error: unknown) {
  return ((error as HttpException).getResponse() as { errorCode: string }).errorCode;
}

function reportRow(overrides: Record<string, unknown> = {}) {
  return {
    id: REPORT_ID,
    reporter_id: RECIPIENT_ID,
    target_type: 'claim',
    target_user_id: DONOR_ID,
    target_listing_id: LISTING_ID,
    target_claim_id: CLAIM_ID,
    category: 'food_safety_or_quality',
    description: 'The rice smelled spoiled when we opened it',
    evidence_photos: [PHOTO],
    status: 'open',
    resolution_action: null,
    outcome_notes: null,
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    reporter_name: 'Asha',
    reporter_email: 'asha@example.com',
    reporter_role: 'recipient',
    target_user_name: 'Kacchi Bhai',
    target_user_role: 'donor',
    target_user_status: 'active',
    target_listing_title: 'Biryani',
    target_listing_status: 'listed',
    target_claim_status: 'closed',
    reviewer_name: null,
    ...overrides,
  };
}

interface State {
  report?: Record<string, unknown> | null;
  claim?: { recipient_id: string; donor_id: string; listing_id: string } | null;
  listing?: { donor_id: string; claimed: boolean } | null;
  duplicate?: boolean;
  donorListings?: { id: string; title: string }[];
  donorClaims?: Record<string, unknown>[];
  recipientClaims?: Record<string, unknown>[];
  listingRemoved?: boolean;
}

function setup(state: State = {}) {
  const handler = vi.fn(async (sql: string, _params: unknown[] = []) => {
    if (sql.includes('FROM public.claims c JOIN public.listings l')) return { rows: state.claim ? [state.claim] : [] };
    if (sql.includes('AS claimed')) return { rows: state.listing ? [state.listing] : [] };
    if (sql.includes("status IN ('open', 'under_review')") && sql.includes('LIMIT 1')) {
      return { rows: state.duplicate ? [{ '?column?': 1 }] : [] };
    }
    if (sql.includes('INSERT INTO public.reports')) return { rows: [{ id: REPORT_ID }] };
    if (sql.includes('FROM public.reports r') && sql.includes('WHERE r.id = $1')) {
      return { rows: state.report === null ? [] : [reportRow(state.report ?? {})] };
    }
    if (sql.includes("UPDATE public.listings SET status = 'cancelled'") && sql.includes('WHERE id = $1')) {
      return { rows: state.listingRemoved === false ? [] : [{ title: 'Biryani', status: 'cancelled' }] };
    }
    if (sql.includes("UPDATE public.listings SET status = 'cancelled'") && sql.includes('donor_id = $1')) {
      return { rows: state.donorListings ?? [] };
    }
    if (sql.includes('WITH open_claims AS')) {
      if (sql.includes('recipient_id = $1')) return { rows: state.recipientClaims ?? [] };
      return { rows: state.donorClaims ?? [] };
    }
    if (sql.includes('SELECT id FROM public.users')) return { rows: [{ id: DONOR_ID }] };
    return { rows: [], rowCount: 1 };
  });
  const updateUserById = vi.fn(async () => ({ data: {}, error: null }));
  const createSignedUrls = vi.fn(async (paths: string[]) => ({
    data: paths.map((path) => ({ path, signedUrl: `https://signed.example/${path}` })),
    error: null,
  }));
  const db = {
    query: handler,
    withTransaction: vi.fn(async (fn: (client: unknown) => unknown) => fn({ query: handler })),
    supabaseAdmin: {
      auth: { admin: { updateUserById } },
      storage: { from: () => ({ createSignedUrls, upload: vi.fn(), remove: vi.fn() }) },
    },
  } as unknown as DatabaseService;
  const statements = () => handler.mock.calls.map((c) => ({ sql: String(c[0]), params: c[1] as unknown[] }));
  return { service: new ReportsService(db), statements, updateUserById };
}

const foodReport = (overrides: Record<string, unknown> = {}) =>
  createReportSchema.parse({
    targetType: 'claim',
    targetId: CLAIM_ID,
    category: 'food_safety_or_quality',
    description: 'The rice smelled spoiled when we opened it',
    evidencePhotos: [PHOTO],
    ...overrides,
  });

const resolution = (overrides: Record<string, unknown> = {}) =>
  resolveReportSchema.parse({
    status: 'resolved',
    resolutionAction: 'user_suspended',
    outcomeNotes: 'Second food safety complaint this month',
    ...overrides,
  });

describe('Spec 08: Ratings, Feedback & Reporting Tests', () => {
  describe('Report validation (FR-44, FR-45)', () => {
    it('requires a photo for food safety reports and a fitting target per category', () => {
      expect(createReportSchema.safeParse({ ...foodReport(), evidencePhotos: [] }).success).toBe(false);
      expect(
        createReportSchema.safeParse({ targetType: 'user', targetId: DONOR_ID, category: 'inappropriate_listing', description: 'Selling food, not donating' }).success,
      ).toBe(false);
      expect(createReportSchema.safeParse({ ...foodReport(), evidencePhotos: ['https://evil.example/x.jpg'] }).success).toBe(false);
    });

    it('never lets a dismissal carry a moderation action', () => {
      expect(resolveReportSchema.safeParse({ status: 'dismissed', resolutionAction: 'user_banned', outcomeNotes: 'Not enough evidence' }).success).toBe(false);
      expect(resolveReportSchema.safeParse({ status: 'resolved', resolutionAction: 'warning', outcomeNotes: '' }).success).toBe(false);
    });
  });

  describe('Filing reports (FR-44, FR-45)', () => {
    it('lets a recipient report a food problem on their claim, against the donor', async () => {
      const { service, statements } = setup({ claim: { recipient_id: RECIPIENT_ID, donor_id: DONOR_ID, listing_id: LISTING_ID } });
      const report = await service.createReport(recipient, foodReport());

      const insert = statements().find((s) => s.sql.includes('INSERT INTO public.reports'))!;
      expect(insert.params.slice(0, 6)).toEqual([RECIPIENT_ID, 'claim', DONOR_ID, LISTING_ID, CLAIM_ID, 'food_safety_or_quality']);
      expect(insert.params[7]).toEqual([PHOTO]);
      expect(report).toMatchObject({ status: 'open', evidenceCount: 1, actionTaken: false });
      expect(report).not.toHaveProperty('outcomeNotes');
    });

    it('only accepts evidence the reporter uploaded', async () => {
      const { service } = setup({ claim: { recipient_id: RECIPIENT_ID, donor_id: DONOR_ID, listing_id: LISTING_ID } });
      const foreign = `${DONOR_ID}/33333333-3333-4333-8333-333333333333.jpg`;
      await expect(service.createReport(recipient, foodReport({ evidencePhotos: [foreign] }))).rejects.toThrow(BadRequestException);
    });

    it('keeps food safety reports to recipients who received the food', async () => {
      const { service } = setup({ listing: { donor_id: DONOR_ID, claimed: false } });
      const donorPhoto = `${DONOR_ID}/33333333-3333-4333-8333-333333333333.jpg`;
      await expect(service.createReport(donor, foodReport({ evidencePhotos: [donorPhoto] }))).rejects.toThrow(
        'Only recipients can report a food quality or safety problem',
      );
      await expect(
        service.createReport(recipient, foodReport({ targetType: 'listing', targetId: LISTING_ID })),
      ).rejects.toThrow('You can report food problems on food you collected or were given');
    });

    it('lets any user report misconduct or an inappropriate listing', async () => {
      const { service, statements } = setup({ listing: { donor_id: DONOR_ID, claimed: false } });
      await service.createReport(recipient, createReportSchema.parse({
        targetType: 'listing', targetId: LISTING_ID, category: 'inappropriate_listing', description: 'Photos show alcohol, not food',
      }));
      const insert = statements().find((s) => s.sql.includes('INSERT INTO public.reports'))!;
      expect(insert.params.slice(2, 5)).toEqual([DONOR_ID, LISTING_ID, null]);
    });

    it('limits each reporter to 10 reports an hour, whatever their IP', async () => {
      const { service, statements } = setup({ claim: { recipient_id: RECIPIENT_ID, donor_id: DONOR_ID, listing_id: LISTING_ID } });
      const handler = (service as unknown as { databaseService: { query: ReturnType<typeof vi.fn> } }).databaseService.query;
      const original = handler.getMockImplementation()!;
      handler.mockImplementation(async (sql: string, params: unknown[] = []) =>
        sql.includes("INTERVAL '1 hour'") ? { rows: [{ total: 10 }] } : original(sql, params),
      );
      const error = await service.createReport(recipient, foodReport()).catch((e) => e);
      expect(error.getStatus()).toBe(429);
      expect(error.getResponse().message).toBe('You can send up to 10 reports an hour. Please try again later.');
      expect(statements().some((s) => s.sql.includes('INSERT INTO public.reports'))).toBe(false);
    });

    it('rejects reporting yourself, strangers’ claims and duplicates', async () => {
      const self = setup();
      await expect(self.service.createReport(donor, createReportSchema.parse({
        targetType: 'user', targetId: DONOR_ID, category: 'misconduct', description: 'Testing self report here',
      }))).rejects.toThrow('You cannot report yourself');

      const stranger = setup({ claim: { recipient_id: 'other', donor_id: 'other-donor', listing_id: LISTING_ID } });
      await expect(stranger.service.createReport(recipient, foodReport())).rejects.toThrow(ForbiddenException);

      const dup = setup({ claim: { recipient_id: RECIPIENT_ID, donor_id: DONOR_ID, listing_id: LISTING_ID }, duplicate: true });
      await expect(dup.service.createReport(recipient, foodReport())).rejects.toThrow(ConflictException);
    });
  });

  describe('Admin moderation (FR-46, FR-56)', () => {
    it('suspends the donor, stops their listings and claims, audits and revokes sessions', async () => {
      const { service, statements, updateUserById } = setup({
        donorListings: [{ id: LISTING_ID, title: 'Biryani' }],
        donorClaims: [{ id: 'c-2', listing_id: LISTING_ID, recipient_id: 'r-2', donor_id: DONOR_ID, listing_title: 'Biryani', quantity: 4, status: 'accepted' }],
      });
      await service.resolveReport(admin, REPORT_ID, resolution(), '127.0.0.1');

      const sql = statements();
      expect(sql.find((s) => s.sql.includes('UPDATE public.users SET status = $2'))!.params).toEqual([DONOR_ID, 'suspended']);
      expect(sql.some((s) => s.sql.includes('recurring_listing_schedules SET is_active = FALSE'))).toBe(true);
      const cancel = sql.find((s) => s.sql.includes('WITH open_claims AS') && s.sql.includes('listing_id = ANY'))!;
      expect(cancel.params).toEqual([[LISTING_ID], 'donor_unavailable']);

      const update = sql.find((s) => s.sql.includes('UPDATE public.reports') && s.sql.includes('outcome_notes'))!;
      expect(update.params).toEqual([REPORT_ID, 'resolved', 'user_suspended', 'Second food safety complaint this month', admin.id]);

      const audits = sql.filter((s) => s.sql.includes('INSERT INTO public.audit_logs'));
      expect(audits.map((a) => a.params[1])).toEqual(['report.resolve', 'user.suspend']);
      expect(JSON.parse(audits[1]!.params[5] as string)).toMatchObject({ before: { status: 'active' }, after: { status: 'suspended' } });
      expect(audits[0]!.params[6]).toBe('127.0.0.1');

      const notify = sql.find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[0]).toEqual(['r-2', DONOR_ID, RECIPIENT_ID]);
      expect(notify.params[1]).toEqual(['claim_cancelled', 'moderation_warning', 'report_resolved']);
      expect(updateUserById).toHaveBeenCalledWith(DONOR_ID, { ban_duration: '876000h' });
    });

    it('returns accepted quantities when a recipient is banned', async () => {
      const { service, statements } = setup({
        report: { target_user_id: RECIPIENT_ID, target_user_role: 'recipient', reporter_id: DONOR_ID, category: 'no_show' },
        recipientClaims: [
          { id: 'c-3', listing_id: LISTING_ID, recipient_id: RECIPIENT_ID, donor_id: DONOR_ID, listing_title: 'Biryani', quantity: 6, status: 'accepted' },
          { id: 'c-4', listing_id: 'l-9', recipient_id: RECIPIENT_ID, donor_id: 'd-9', listing_title: 'Bread', quantity: 2, status: 'claimed' },
        ],
      });
      await service.resolveReport(admin, REPORT_ID, resolution({ resolutionAction: 'user_banned' }), null);
      const restore = statements().find((s) => s.sql.includes('LEAST(l.quantity'))!;
      expect(restore.params).toEqual([[LISTING_ID], [6]]);
    });

    it('removes a listing and cancels its open claims', async () => {
      const { service, statements, updateUserById } = setup({
        donorClaims: [{ id: 'c-5', listing_id: LISTING_ID, recipient_id: 'r-5', donor_id: DONOR_ID, listing_title: 'Biryani', quantity: 3, status: 'claimed' }],
      });
      await service.resolveReport(admin, REPORT_ID, resolution({ resolutionAction: 'listing_removed' }), null);
      const sql = statements();
      expect(sql.some((s) => s.sql.includes("UPDATE public.listings SET status = 'cancelled'") && s.params[0] === LISTING_ID)).toBe(true);
      expect(sql.filter((s) => s.sql.includes('INSERT INTO public.audit_logs')).map((a) => a.params[1])).toEqual(['report.resolve', 'listing.remove']);
      expect(updateUserById).not.toHaveBeenCalled();
    });

    it('dismisses without touching anyone and tells the reporter', async () => {
      const { service, statements } = setup();
      await service.resolveReport(admin, REPORT_ID, resolution({ status: 'dismissed', resolutionAction: 'none' }), null);
      const sql = statements();
      expect(sql.some((s) => s.sql.includes('UPDATE public.users'))).toBe(false);
      const notify = sql.find((s) => s.sql.includes('INSERT INTO public.notifications'))!;
      expect(notify.params[1]).toEqual(['report_resolved']);
      expect((notify.params[4] as string[])[0]).toContain('No further action was needed');
      expect(sql.find((s) => s.sql.includes('INSERT INTO public.audit_logs'))!.params[1]).toBe('report.dismiss');
    });

    it('refuses to resolve twice, to sanction admins, or to remove a missing listing', async () => {
      const closed = setup({ report: { status: 'resolved' } });
      await expect(closed.service.resolveReport(admin, REPORT_ID, resolution(), null)).rejects.toThrow(ConflictException);

      const adminTarget = setup({ report: { target_user_role: 'admin' } });
      await expect(adminTarget.service.resolveReport(admin, REPORT_ID, resolution(), null)).rejects.toThrow(BadRequestException);

      const noListing = setup({ report: { target_listing_id: null, target_type: 'user' } });
      await expect(
        noListing.service.resolveReport(admin, REPORT_ID, resolution({ resolutionAction: 'listing_removed' }), null),
      ).rejects.toThrow('This report has no listing to remove');

      const missing = setup({ report: null });
      await expect(missing.service.getReport(REPORT_ID)).rejects.toThrow(NotFoundException);
    });

    it('shows admins evidence through signed links', async () => {
      const { service } = setup();
      const report = await service.getReport(REPORT_ID);
      expect(report.evidence).toEqual([{ path: PHOTO, url: `https://signed.example/${PHOTO}` }]);
      expect(report.priority).toBe(true);
    });
  });

  describe('Public profile (FR-47)', () => {
    it('returns rating average, count and completed handovers, without contact details', async () => {
      const handler = vi.fn(async (sql: string) => {
        if (sql.includes('get_public_profile_stats')) {
          return {
            rows: [{
              id: DONOR_ID, name: 'Kacchi Bhai', role: 'donor', status: 'active', donor_type: 'restaurant', created_at: '2026-01-01',
              org_name: 'Kacchi Bhai Ltd', org_type: 'restaurant', org_verified: true,
              average_rating: 4.8, rating_count: 24, completed_handovers: 31,
            }],
          };
        }
        return { rows: [{ score: 5, comment: 'Great food', created_at: '2026-11-01', rater_name: 'Asha Shelter' }] };
      });
      const profile = await new UsersService({ query: handler } as unknown as DatabaseService).getPublicProfile(DONOR_ID);
      expect(profile).toMatchObject({
        name: 'Kacchi Bhai',
        available: true,
        organization: { name: 'Kacchi Bhai Ltd', verified: true },
        stats: { averageRating: 4.8, ratingCount: 24, completedHandovers: 31 },
        recentRatings: [{ score: 5, raterName: 'Asha Shelter' }],
      });
      expect(profile).not.toHaveProperty('email');
      expect(profile).not.toHaveProperty('phone');
    });

    it('has no public profile for unknown, admin or deactivated users', async () => {
      const service = new UsersService({ query: vi.fn(async () => ({ rows: [] })) } as unknown as DatabaseService);
      const error = await service.getPublicProfile(DONOR_ID).catch((e) => e);
      expect(error).toBeInstanceOf(NotFoundException);
      expect(errorCode(error)).toBe('NOT_FOUND');
    });
  });
});

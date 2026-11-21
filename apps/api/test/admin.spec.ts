import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { HttpException } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import {
  adminAnalyticsQuerySchema,
  adminSuspendUserSchema,
  auditLogQuerySchema,
  REFERENCE_DATA_SCHEMAS,
} from '@shareplate/validations';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ROLES_KEY } from '../src/common/decorators/roles.decorator';
import { DatabaseService } from '../src/database/database.service';
import { AdminAnalyticsService } from '../src/modules/admin/admin-analytics.service';
import { AdminUsersService } from '../src/modules/admin/admin-users.service';
import {
  AdminController,
  AdminListingsController,
  AdminUsersController,
} from '../src/modules/admin/admin.controller';
import { diffSnapshots } from '../src/modules/audit/audit-log';
import { AuditLogService } from '../src/modules/audit/audit-log.service';
import { ListingPhotosService } from '../src/modules/listings/listing-photos.service';
import { ListingsService } from '../src/modules/listings/listings.service';
import { AdminReferenceDataController } from '../src/modules/reference-data/reference-data.controller';
import { ReferenceDataService } from '../src/modules/reference-data/reference-data.service';
import { SearchAlertsService } from '../src/modules/search-alerts/search-alerts.service';

const USER_ID = '22222222-2222-4222-8222-222222222222';
const DONOR_ID = '11111111-1111-4111-8111-111111111111';
const LISTING_ID = '55555555-5555-4555-8555-555555555555';
const AREA_ID = '77777777-7777-4777-8777-777777777777';
const ITEM_ID = '88888888-8888-4888-8888-888888888888';

const admin: AuthenticatedUser = {
  id: '44444444-4444-4444-8444-444444444444',
  name: 'Admin',
  role: 'admin',
  status: 'active',
  language: 'en',
};

function errorOf(error: unknown) {
  const http = error as HttpException;
  return { status: http.getStatus(), ...(http.getResponse() as { errorCode: string; details?: object }) };
}

async function rejection(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return errorOf(error);
  }
  throw new Error('Expected the call to fail');
}

type Handler = (sql: string, params: unknown[]) => { rows: unknown[]; rowCount?: number } | undefined;

/** A DatabaseService double: `route` answers a statement, or falls through to no rows. */
function createDb(route: Handler = () => undefined) {
  const handler = vi.fn(async (sql: string, params: unknown[] = []) => {
    const answer = route(sql, params);
    if (answer instanceof Error) throw answer;
    return answer ?? { rows: [], rowCount: 0 };
  });
  const updateUserById = vi.fn(async () => ({ data: {}, error: null }));
  const db = {
    query: handler,
    withTransaction: vi.fn(async (fn: (client: unknown) => unknown) => fn({ query: handler })),
    supabaseAdmin: { auth: { admin: { updateUserById } } },
  } as unknown as DatabaseService;
  const statements = () =>
    handler.mock.calls.map((call) => ({ sql: String(call[0]), params: (call[1] ?? []) as unknown[] }));
  const find = (fragment: string) => statements().filter((s) => s.sql.includes(fragment));
  return { db, handler, statements, find, updateUserById };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Spec 10: Administration Console', () => {
  describe('Validation (FR-53 to FR-57)', () => {
    it('requires a reason to suspend and defaults to a suspension', () => {
      expect(adminSuspendUserSchema.safeParse({ reason: 'no' }).success).toBe(false);
      expect(adminSuspendUserSchema.parse({ reason: 'Repeated no-shows' })).toEqual({
        reason: 'Repeated no-shows',
        status: 'suspended',
      });
      expect(adminSuspendUserSchema.safeParse({ reason: 'Repeated no-shows', status: 'deactivated' }).success).toBe(false);
    });

    it('limits analytics and audit ranges to ordered dates within a year', () => {
      expect(adminAnalyticsQuerySchema.safeParse({ from: '2026-11-02', to: '2026-11-01' }).success).toBe(false);
      expect(adminAnalyticsQuerySchema.safeParse({ from: '2025-11-01', to: '2026-11-01' }).success).toBe(true);
      expect(adminAnalyticsQuerySchema.safeParse({ from: '2025-10-31', to: '2026-11-01' }).success).toBe(false);
      expect(auditLogQuerySchema.parse({ action: '' })).toMatchObject({ action: undefined, page: 1, limit: 20 });
      expect(auditLogQuerySchema.safeParse({ targetType: 'payment' }).success).toBe(false);
    });

    it('checks reference data slugs, rates and area coordinates', () => {
      const { categories, units, areas } = REFERENCE_DATA_SCHEMAS;
      expect(categories.create.safeParse({ slug: 'Street Food', nameEn: 'Street food', nameBn: 'খাবার' }).success).toBe(false);
      expect(categories.create.parse({ slug: ' Pitha ', nameEn: 'Pitha', nameBn: 'পিঠা' })).toMatchObject({
        slug: 'pitha',
        isActive: true,
        sortOrder: 0,
        icon: null,
      });
      expect(units.create.safeParse({ code: 'bowls', nameEn: 'Bowls', nameBn: 'বাটি', mealsPerUnit: 0, kgPerUnit: 1 }).success).toBe(false);
      expect(areas.create.safeParse({ slug: 'soho', nameEn: 'Soho', nameBn: 'ক', lat: 51.5, lng: -0.1 }).success).toBe(false);
      // An update must change something, and leaves unspecified fields (and defaults) alone
      expect(categories.update.safeParse({}).success).toBe(false);
      expect(categories.update.parse({ isActive: false })).toEqual({ isActive: false });
    });
  });

  describe('Admin-only access (FR-53 to FR-57)', () => {
    it('restricts every admin controller to the admin role', () => {
      for (const controller of [AdminController, AdminUsersController, AdminListingsController, AdminReferenceDataController]) {
        expect(Reflect.getMetadata(ROLES_KEY, controller)).toEqual(['admin']);
      }
    });
  });

  describe('User suspension & reactivation (FR-53, FR-56)', () => {
    function usersService(user: Record<string, unknown> | null, cancelled: Record<string, unknown>[] = []) {
      const ctx = createDb((sql) => {
        if (sql.includes('FROM public.users WHERE id = $1 FOR UPDATE')) return { rows: user ? [user] : [] };
        if (sql.includes('WITH open_claims AS') && sql.includes('recipient_id = $1')) return { rows: cancelled };
        if (sql.includes('FROM public.users u') && sql.includes('WHERE u.id = $1')) {
          return { rows: [{ id: USER_ID, name: 'Asha Shelter', role: 'recipient', status: 'suspended', created_at: new Date() }] };
        }
        return undefined;
      });
      const service = new AdminUsersService(ctx.db, new AuditLogService(ctx.db));
      return { service, ...ctx };
    }
    const activeRecipient = { id: USER_ID, name: 'Asha Shelter', role: 'recipient', status: 'active', anonymized_at: null };

    it('suspends, cancels open claims, notifies, audits with the reason and revokes sessions', async () => {
      const accepted = {
        id: 'claim-1',
        listing_id: LISTING_ID,
        recipient_id: USER_ID,
        donor_id: DONOR_ID,
        listing_title: 'Biryani',
        quantity: 4,
        status: 'accepted',
      };
      const { service, find, updateUserById } = usersService(activeRecipient, [accepted]);

      await service.suspendUser(admin, USER_ID, { reason: 'Repeated no-shows', status: 'suspended' }, '203.0.113.9');

      expect(find('UPDATE public.users SET status = $2')[0]!.params).toEqual([USER_ID, 'suspended']);
      // The accepted quantity goes back on the listing
      expect(find('remaining_quantity = LEAST')[0]!.params).toEqual([[LISTING_ID], [4]]);

      const notify = find('INSERT INTO public.notifications')[0]!.params as unknown[][];
      expect(notify[0]).toEqual([DONOR_ID, USER_ID]);
      expect(notify[4]![1]).toContain('Reason: Repeated no-shows');
      expect(notify[6]).toEqual(['claim', null]);

      const audit = find('INSERT INTO public.audit_logs')[0]!.params;
      expect(audit.slice(0, 5)).toEqual([admin.id, 'user.suspend', 'user', USER_ID, 'Repeated no-shows']);
      expect(JSON.parse(audit[5] as string)).toEqual({
        label: 'Asha Shelter',
        before: { status: 'active' },
        after: { status: 'suspended' },
        cancelledListings: 0,
        cancelledClaims: 1,
      });
      expect(audit[6]).toBe('203.0.113.9');
      expect(updateUserById).toHaveBeenCalledWith(USER_ID, { ban_duration: '876000h' });
    });

    it('records a ban as user.ban', async () => {
      const { service, find } = usersService(activeRecipient);
      await service.suspendUser(admin, USER_ID, { reason: 'Fraudulent listings', status: 'banned' }, null);
      expect(find('INSERT INTO public.audit_logs')[0]!.params[1]).toBe('user.ban');
    });

    it('refuses admins, repeated sanctions, deactivated and unknown accounts', async () => {
      const cases: [Record<string, unknown> | null, number][] = [
        [{ ...activeRecipient, role: 'admin' }, 400],
        [{ ...activeRecipient, status: 'suspended' }, 409],
        [{ ...activeRecipient, status: 'deactivated' }, 409],
        [{ ...activeRecipient, anonymized_at: new Date() }, 409],
        [null, 404],
      ];
      for (const [user, status] of cases) {
        const { service, find, updateUserById } = usersService(user);
        const error = await rejection(service.suspendUser(admin, USER_ID, { reason: 'Some reason', status: 'suspended' }, null));
        expect(error.status).toBe(status);
        expect(find('INSERT INTO public.audit_logs')).toHaveLength(0);
        expect(updateUserById).not.toHaveBeenCalled();
      }
    });

    it('reactivates a suspended account, audits it and lifts the auth ban', async () => {
      const { service, find, updateUserById } = usersService({ ...activeRecipient, status: 'suspended' });
      await service.reactivateUser(admin, USER_ID, { reason: 'Appeal accepted' }, null);

      expect(find("SET status = 'active'")).toHaveLength(1);
      const audit = find('INSERT INTO public.audit_logs')[0]!.params;
      expect(audit.slice(1, 5)).toEqual(['user.reactivate', 'user', USER_ID, 'Appeal accepted']);
      expect(updateUserById).toHaveBeenCalledWith(USER_ID, { ban_duration: 'none' });
    });

    it('only reactivates suspended or banned accounts', async () => {
      const { service } = usersService(activeRecipient);
      expect((await rejection(service.reactivateUser(admin, USER_ID, { reason: 'Appeal accepted' }, null))).status).toBe(409);
    });

    it('searches with escaped wildcards, role and status filters', async () => {
      const { service, find } = usersService(null);
      const result = await service.listUsers({ q: '50%_off', role: 'donor', status: 'active', page: 2, limit: 10 });
      expect(find('FROM public.users u')[0]!.params).toEqual(['%50\\%\\_off%', 'donor', 'active', 10, 10]);
      expect(result.meta).toEqual({ page: 2, limit: 10, totalItems: 0, totalPages: 0 });
    });
  });

  describe('Listing moderation (FR-54, FR-56)', () => {
    function listingsService(cancelled: { id: string; recipient_id: string }[] = []) {
      let snapshots = 0;
      const ctx = createDb((sql) => {
        if (sql.includes('FROM public.listings') && sql.includes('FOR UPDATE')) {
          return {
            rows: [
              {
                id: LISTING_ID,
                donor_id: DONOR_ID,
                title: 'Chicken biryani',
                status: 'listed',
                remaining_quantity: 10,
                prepared_at: new Date(),
                expires_at: new Date(Date.now() + 3_600_000),
                pickup_window_start: new Date(),
                pickup_window_end: new Date(Date.now() + 1_800_000),
              },
            ],
          };
        }
        if (sql.includes('accepted_quantity')) {
          return { rows: [{ accepted_quantity: 0, pending_claims: 0, accepted_claims: 0, completed_claims: 0 }] };
        }
        if (sql.includes('UPDATE public.claims')) return { rows: cancelled };
        if (sql.includes('category_ok')) {
          return { rows: [{ category_ok: true, unit_ok: true, area_ok: true, allergen_count: 0 }] };
        }
        if (sql.includes('auto_accept_first_claim, area_id, status')) {
          // Snapshot before, then after the edit
          const edited = snapshots++ > 0;
          return { rows: [{ title: edited ? 'Chicken biryani (8 trays)' : 'Chicken biryani', quantity: 10, status: 'listed' }] };
        }
        return undefined;
      });
      const service = new ListingsService(ctx.db, new ListingPhotosService(ctx.db), {
        notifyMatchingAlerts: vi.fn(),
      } as unknown as SearchAlertsService);
      vi.spyOn(service, 'getListing').mockResolvedValue({} as never);
      return { service, ...ctx };
    }

    it('removing a listing cancels claims, tells the Donor why and audits the reason', async () => {
      const { service, find } = listingsService([{ id: 'claim-1', recipient_id: USER_ID }]);
      await service.cancelListing(admin, LISTING_ID, { reason: 'Unsafe storage in photos' }, null);

      expect(find("UPDATE public.listings SET status = 'cancelled'")).toHaveLength(1);
      const notify = find('INSERT INTO public.notifications')[0]!.params as unknown[][];
      expect(notify[0]).toEqual([USER_ID, DONOR_ID]);
      expect(notify[4]![0]).toContain('removed by Shareplate moderation');
      expect(notify[2]![1]).toBe('Your listing was removed');
      expect(notify[4]![1]).toContain('Reason: Unsafe storage in photos');

      const audit = find('INSERT INTO public.audit_logs')[0]!.params;
      expect(audit.slice(0, 5)).toEqual([admin.id, 'listing.remove', 'listing', LISTING_ID, 'Unsafe storage in photos']);
      expect(JSON.parse(audit[5] as string)).toMatchObject({ before: { status: 'listed' }, after: { status: 'cancelled' }, cancelledClaims: 1 });
    });

    it('a Donor cancelling their own listing is not audited', async () => {
      const { service, find } = listingsService();
      const donor: AuthenticatedUser = { ...admin, id: DONOR_ID, role: 'donor' };
      await service.cancelListing(donor, LISTING_ID, {}, null);
      expect(find('INSERT INTO public.audit_logs')).toHaveLength(0);
    });

    it('an admin edit is audited with only the changed fields before and after', async () => {
      const { service, find } = listingsService();
      await service.updateListing(admin, LISTING_ID, { title: 'Chicken biryani (8 trays)' }, null);
      const metadata = JSON.parse(find('INSERT INTO public.audit_logs')[0]!.params[5] as string);
      expect(metadata).toEqual({
        label: 'Chicken biryani',
        fields: ['title'],
        before: { title: 'Chicken biryani' },
        after: { title: 'Chicken biryani (8 trays)' },
      });
    });
  });

  describe('Analytics accuracy (FR-55)', () => {
    function analytics(totals: Record<string, unknown>) {
      const ctx = createDb((sql) => {
        if (sql.includes('total_listings')) {
          return {
            rows: [
              {
                total_listings: 0,
                expired_listings: 0,
                listings_completed: 0,
                listings_claimed: 0,
                avg_time_to_claim: null,
                claimed_within_target: 0,
                total_claims: 0,
                completed_handovers: 0,
                total_meals: 0,
                total_kg: 0,
                active_donors: 0,
                active_recipients: 0,
                active_users: 0,
                pending_verifications: 2,
                open_reports: 3,
                priority_reports: 1,
                area_name: null,
                area_exists: true,
                ...totals,
              },
            ],
          };
        }
        if (sql.includes('generate_series')) {
          return { rows: [{ period: '2026-11-21', listings: 3, claims: 2, completed_handovers: 1, meals: 25 }] };
        }
        return undefined;
      });
      return { service: new AdminAnalyticsService(ctx.db), ...ctx };
    }

    it('computes completion rate and average time-to-claim for the area and window', async () => {
      const { service, find } = analytics({
        total_listings: 8,
        listings_completed: 3,
        listings_claimed: 6,
        avg_time_to_claim: 27.46,
        claimed_within_target: 4,
        area_name: 'Dhanmondi',
      });
      const result = await service.getAnalytics({ from: '2026-11-01', to: '2026-11-21', areaId: AREA_ID });

      expect(result.completionRatePct).toBe(37.5);
      expect(result.avgTimeToClaimMinutes).toBe(27.5);
      expect(result.claimedWithinTargetPct).toBe(66.7);
      expect(result.range).toEqual({ from: '2026-11-01', to: '2026-11-21', areaId: AREA_ID, areaName: 'Dhanmondi', bucket: 'day' });
      expect(result.queues).toEqual({ pendingVerifications: 2, openReports: 3, priorityReports: 1 });
      expect(result.series[0]).toEqual({ period: '2026-11-21', listings: 3, claims: 2, completedHandovers: 1, meals: 25 });
      // Dhaka calendar days, the area and the 30-minute target are bound as parameters
      expect(find('total_listings')[0]!.params).toEqual(['2026-11-01', '2026-11-21', 'Asia/Dhaka', AREA_ID, 30]);
      expect(find('generate_series')[0]!.params).toEqual(['2026-11-01', '2026-11-21', 'Asia/Dhaka', AREA_ID, 'day']);
    });

    it('defaults to the last 30 Dhaka days, and buckets long ranges by week', async () => {
      vi.useFakeTimers();
      // 20 Nov 21:00 UTC is already 21 Nov in Dhaka (UTC+6)
      vi.setSystemTime(new Date('2026-11-20T21:00:00Z'));
      const { service, find } = analytics({});
      const result = await service.getAnalytics({});
      expect(result.range).toMatchObject({ from: '2026-10-23', to: '2026-11-21', bucket: 'day' });
      expect(result.avgTimeToClaimMinutes).toBeNull();
      expect(result.completionRatePct).toBe(0);

      await service.getAnalytics({ from: '2026-06-01', to: '2026-11-21' });
      expect(find('generate_series')[1]!.params[4]).toBe('week');
    });

    it('returns 404 for an unknown area', async () => {
      const { service } = analytics({ area_exists: false });
      expect((await rejection(service.getAnalytics({ areaId: AREA_ID }))).status).toBe(404);
    });
  });

  describe('Reference data management (FR-57, NFR-19)', () => {
    const category = { id: ITEM_ID, slug: 'pitha', nameEn: 'Pitha', nameBn: 'পিঠা', icon: null, sortOrder: 5, isActive: true, usageCount: 0, createdAt: new Date() };

    it('adds a category, audits it, and the public list reads it without a deploy', async () => {
      const ctx = createDb((sql) => {
        if (sql.includes('INSERT INTO public.food_categories')) return { rows: [{ id: ITEM_ID }] };
        if (sql.includes('FROM public.food_categories t')) return { rows: [category] };
        if (sql.includes('FROM public.food_categories') && sql.includes('WHERE is_active')) {
          return { rows: [{ id: ITEM_ID, slug: 'pitha', name_en: 'Pitha', name_bn: 'পিঠা', icon: null }] };
        }
        return undefined;
      });
      const service = new ReferenceDataService(ctx.db);
      const input = REFERENCE_DATA_SCHEMAS.categories.create.parse({ slug: 'pitha', nameEn: 'Pitha', nameBn: 'পিঠা', sortOrder: 5 });
      const created = await service.createItem(admin, 'categories', input, null);

      expect(created).toMatchObject({ id: ITEM_ID, slug: 'pitha' });
      expect(ctx.find('INSERT INTO public.food_categories')[0]!.params).toEqual(['pitha', 'Pitha', 'পিঠা', null, 5, true]);
      const audit = ctx.find('INSERT INTO public.audit_logs')[0]!.params;
      expect(audit.slice(1, 4)).toEqual(['refdata.create', 'reference_data', ITEM_ID]);
      expect(JSON.parse(audit[5] as string)).toMatchObject({ type: 'categories', label: 'Pitha', after: { slug: 'pitha', isActive: true } });

      // The listing wizard reads the same table on every request: the new item is selectable
      const live = await service.getActiveReferenceData();
      expect(live.categories.map((c) => c.slug)).toContain('pitha');
    });

    it('turns a duplicate slug into a 409 field error', async () => {
      const ctx = createDb((sql) => {
        if (sql.includes('INSERT INTO public.allergen_tags')) return Object.assign(new Error('duplicate'), { code: '23505' }) as never;
        return undefined;
      });
      const error = await rejection(
        new ReferenceDataService(ctx.db).createItem(admin, 'allergens', { slug: 'nuts', nameEn: 'Nuts', nameBn: 'বাদাম', isActive: true }, null),
      );
      expect(error).toMatchObject({ status: 409, details: { slug: ['This slug is already used'] } });
      expect(ctx.find('INSERT INTO public.audit_logs')).toHaveLength(0);
    });

    it('audits only what changed, and moves an area keeping the other coordinate', async () => {
      let reads = 0;
      const ctx = createDb((sql) => {
        if (sql.includes('FROM public.areas t')) {
          reads += 1;
          return { rows: [{ id: ITEM_ID, slug: 'mirpur', city: 'Dhaka', nameEn: 'Mirpur', nameBn: 'মিরপুর', lat: reads > 1 ? 23.9 : 23.82, lng: 90.36, isActive: true, usageCount: 4 }] };
        }
        return undefined;
      });
      await new ReferenceDataService(ctx.db).updateItem(admin, 'areas', ITEM_ID, { lat: 23.9 }, null);

      expect(ctx.find('UPDATE public.areas')[0]!.params).toEqual([ITEM_ID, 90.36, 23.9]);
      const metadata = JSON.parse(ctx.find('INSERT INTO public.audit_logs')[0]!.params[5] as string);
      expect(metadata).toEqual({ type: 'areas', label: 'Mirpur', before: { lat: 23.82 }, after: { lat: 23.9 } });
    });

    it('writes no audit entry when an update changes nothing', async () => {
      const ctx = createDb((sql) => (sql.includes('FROM public.food_categories t') ? { rows: [category] } : undefined));
      await new ReferenceDataService(ctx.db).updateItem(admin, 'categories', ITEM_ID, { isActive: true }, null);
      expect(ctx.find('INSERT INTO public.audit_logs')).toHaveLength(0);
    });

    it('returns 404 for an unknown item', async () => {
      const ctx = createDb();
      expect((await rejection(new ReferenceDataService(ctx.db).updateItem(admin, 'units', ITEM_ID, { isActive: false }, null))).status).toBe(404);
    });
  });

  describe('Audit log (FR-56, NFR-20)', () => {
    it('filters by actor, action, target and Dhaka dates, newest first', async () => {
      const ctx = createDb((sql) =>
        sql.includes('FROM public.audit_logs a')
          ? {
              rows: [
                {
                  id: 'log-1',
                  actor_id: admin.id,
                  actor_name: 'Admin',
                  actor_email: 'admin@example.com',
                  action: 'user.suspend',
                  target_type: 'user',
                  target_id: USER_ID,
                  target_label: 'Asha Shelter',
                  reason: 'Repeated no-shows',
                  metadata: { before: { status: 'active' }, after: { status: 'suspended' } },
                  ip_address: '203.0.113.9',
                  created_at: new Date('2026-11-21T04:00:00Z'),
                  total_count: 41,
                },
              ],
            }
          : undefined,
      );
      const result = await new AuditLogService(ctx.db).list(
        auditLogQuerySchema.parse({ actorId: admin.id, action: 'user.suspend', targetType: 'user', from: '2026-11-01', to: '2026-11-21', page: 3, limit: 20 }),
      );
      const { sql, params } = ctx.find('FROM public.audit_logs a')[0]!;
      expect(sql).toContain('ORDER BY a.created_at DESC');
      expect(params).toEqual([admin.id, 'user.suspend', 'user', null, '2026-11-01', '2026-11-21', 'Asia/Dhaka', 20, 40]);
      expect(result.items[0]).toMatchObject({
        actor: { id: admin.id, name: 'Admin' },
        targetLabel: 'Asha Shelter',
        createdAt: '2026-11-21T04:00:00.000Z',
      });
      expect(result.meta).toEqual({ page: 3, limit: 20, totalItems: 41, totalPages: 3 });
    });

    it('diffs snapshots by value, treating dates and numeric strings as equal', () => {
      const at = new Date('2026-11-21T04:00:00Z');
      expect(
        diffSnapshots(
          { title: 'Rice', quantity: '10.00', expires_at: at, tags: ['halal'] },
          { title: 'Rice', quantity: 10, expires_at: at.toISOString(), tags: ['halal', 'vegan'] },
        ),
      ).toEqual({ before: { tags: ['halal'] }, after: { tags: ['halal', 'vegan'] } });
    });

    it('rejects updates, recent deletes and truncation in the database', () => {
      const root = join(__dirname, '../../../supabase/migrations');
      const created = readFileSync(join(root, '0003_organizations_and_verification.sql'), 'utf8');
      const hardened = readFileSync(join(root, '0010_admin_console.sql'), 'utf8');
      expect(created).toContain('BEFORE UPDATE OR DELETE ON public.audit_logs');
      expect(hardened).toContain("RAISE EXCEPTION 'audit_logs rows are immutable (NFR-20)'");
      expect(hardened).toContain("OLD.created_at > NOW() - INTERVAL '1 year'");
      expect(hardened).toContain('BEFORE TRUNCATE ON public.audit_logs');
      expect(hardened).toContain('REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.audit_logs FROM anon, authenticated');
    });
  });
});

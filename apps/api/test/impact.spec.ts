import { BadRequestException, ForbiddenException, StreamableFile } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { impactQuerySchema, impactReceiptQuerySchema } from '@shareplate/validations';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import { DatabaseService } from '../src/database/database.service';
import { ImpactController } from '../src/modules/impact/impact.controller';
import { ImpactService } from '../src/modules/impact/impact.service';

const CLAIM_ID = '66666666-6666-4666-8666-666666666666';

const donor: AuthenticatedUser = { id: 'donor-1', name: 'Kacchi Bhai', role: 'donor', status: 'active', language: 'en' };
const recipient: AuthenticatedUser = {
  id: 'recipient-1',
  name: 'Asha Shelter',
  role: 'recipient',
  status: 'active',
  language: 'en',
  organizationId: 'org-1',
  organizationVerificationStatus: 'approved',
};
const adminUser: AuthenticatedUser = { id: 'admin-1', name: 'Admin', role: 'admin', status: 'active', language: 'en' };

function ledgerSource(quantity: string, mealsPerUnit: string, kgPerUnit: string) {
  return {
    claim_id: CLAIM_ID,
    listing_id: 'listing-1',
    donor_id: donor.id,
    donor_org_id: 'donor-org-1',
    recipient_id: recipient.id,
    recipient_org_id: 'org-1',
    category_id: 'category-1',
    area_id: 'area-1',
    quantity,
    unit_id: 'unit-1',
    meals_per_unit: mealsPerUnit,
    kg_per_unit: kgPerUnit,
  };
}

function historyRow(index: number, overrides: Record<string, unknown> = {}) {
  return {
    id: `ledger-${index}`,
    claim_id: `claim-${index}`,
    listing_id: `listing-${index}`,
    completed_at: new Date(Date.UTC(2026, 0, 1 + (index % 28), 6)),
    listing_title: `Chicken biryani batch ${index}`,
    category_en: 'Cooked Meals',
    category_bn: 'রান্না করা খাবার',
    quantity: 10,
    unit_code: 'kg',
    unit_en: 'Kilograms (kg)',
    unit_bn: 'কিলোগ্রাম',
    estimated_meals: 25,
    estimated_kg: 10,
    counterparty_id: recipient.id,
    counterparty_name: 'Asha',
    counterparty_org_name: 'Asha Shelter',
    counterparty_registration: 'NGO-1234',
    total_count: 2,
    ...overrides,
  };
}

/** A fake database answering the impact statements; records every call. */
function createDb(answers: { history?: Record<string, unknown>[] } = {}) {
  const query = vi.fn(async (sql: string, _params: unknown[] = []) => {
    if (sql.includes('get_public_impact_stats()')) {
      return {
        rows: [
          {
            total_meals_shared: 1250.5,
            total_kg_saved: 480.25,
            total_handovers_completed: 64,
            verified_organizations_count: 12,
          },
        ],
      };
    }
    if (sql.includes('COUNT(*)::int AS handovers') && !sql.includes('generate_series')) {
      return { rows: [{ meals: 49, kg: 18, handovers: 2 }] };
    }
    if (sql.includes('generate_series')) {
      return { rows: [{ month: '2026-11', meals: 49, kg: 18, handovers: 2 }] };
    }
    if (sql.includes('FROM public.users u')) {
      return { rows: [{ name: 'Kacchi Bhai', org_name: 'Kacchi Bhai Ltd', registration_number: 'TL-9001' }] };
    }
    if (sql.includes('FROM public.handover_ledger h')) return { rows: answers.history ?? [historyRow(1), historyRow(2)] };
    return { rows: [] };
  });
  const db = { query } as unknown as DatabaseService;
  const statements = () => query.mock.calls.map((c) => ({ sql: String(c[0]), params: c[1] as unknown[] }));
  return { db, service: new ImpactService(db), statements };
}

/** A transaction client whose claim/listing/unit lookup returns `source`. */
function ledgerClient(source: ReturnType<typeof ledgerSource>) {
  const query = vi.fn(async (sql: string, _params: unknown[] = []) =>
    sql.includes('meals_per_unit') ? { rows: [source] } : { rows: [], rowCount: 1 },
  );
  const inserted = () => query.mock.calls.find((c) => String(c[0]).includes('INSERT INTO public.handover_ledger'));
  return { client: { query }, query, inserted };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Spec 09: Impact Tracking & Reporting', () => {
  describe('Meal conversion on a confirmed handover (FR-48, FR-50)', () => {
    it('records 10 kg at 2.5 meals / 1.0 kg per unit as 25.00 meals and 10.00 kg', async () => {
      const { service } = createDb();
      const { client, inserted } = ledgerClient(ledgerSource('10.00', '2.5000', '1.0000'));

      const result = await service.recordCompletedHandover(client, CLAIM_ID);

      expect(result).toEqual({ estimatedMeals: 25, estimatedKg: 10 });
      const params = inserted()![1] as unknown[];
      expect(params).toEqual([
        CLAIM_ID,
        'listing-1',
        donor.id,
        'donor-org-1',
        recipient.id,
        'org-1',
        'category-1',
        'area-1',
        '10.00',
        'unit-1',
        25,
        10,
      ]);
    });

    it('rounds each estimate to 2 decimals', async () => {
      const { service } = createDb();
      const { client, inserted } = ledgerClient(ledgerSource('1.15', '3.0000', '0.4500'));
      await service.recordCompletedHandover(client, CLAIM_ID);
      expect((inserted()![1] as unknown[]).slice(-2)).toEqual([3.45, 0.52]);
    });

    it('fails the handover transaction when the claim cannot be found', async () => {
      const { service } = createDb();
      const client = { query: vi.fn(async () => ({ rows: [] })) };
      await expect(service.recordCompletedHandover(client, CLAIM_ID)).rejects.toThrow(/not found/);
    });
  });

  describe('Configurable conversion rates (FR-50, NFR-19)', () => {
    it('uses the rate in force at each handover and never rewrites recorded rows', async () => {
      const { service } = createDb();
      // An admin raises trays from 10 to 12 meals between two handovers of 2 trays
      const before = ledgerClient(ledgerSource('2.00', '10.0000', '4.0000'));
      const after = ledgerClient(ledgerSource('2.00', '12.0000', '4.0000'));

      await service.recordCompletedHandover(before.client, CLAIM_ID);
      await service.recordCompletedHandover(after.client, CLAIM_ID);

      expect((before.inserted()![1] as unknown[]).slice(-2)).toEqual([20, 8]);
      expect((after.inserted()![1] as unknown[]).slice(-2)).toEqual([24, 8]);
      const sql = [...before.query.mock.calls, ...after.query.mock.calls].map((c) => String(c[0]));
      expect(sql.some((s) => /UPDATE public\.handover_ledger/.test(s))).toBe(false);
    });
  });

  describe('Personal dashboard (FR-49)', () => {
    it('returns the donor totals, monthly chart and paginated history', async () => {
      const { service, statements } = createDb();
      const result = await service.getMyStats(donor, impactQuerySchema.parse({ page: '1', limit: '10' }));

      expect(result).toMatchObject({
        role: 'donor',
        range: { from: null, to: null },
        totalMeals: 49,
        totalKg: 18,
        totalHandovers: 2,
        monthly: [{ month: '2026-11', meals: 49, kg: 18, handovers: 2 }],
        history: { meta: { page: 1, limit: 10, totalItems: 2, totalPages: 1 } },
      });
      expect(result.history.items[0]).toMatchObject({
        claimId: 'claim-1',
        listingTitle: 'Chicken biryani batch 1',
        quantity: 10,
        unit: { code: 'kg' },
        estimatedMeals: 25,
        counterparty: { userId: recipient.id, name: 'Asha Shelter', registrationNumber: 'NGO-1234' },
      });

      // Every statement is scoped to the donor's own rows
      for (const statement of statements()) {
        expect(statement.sql).toContain('h.donor_id = $1');
        expect(statement.sql).not.toContain('h.recipient_id = $1');
        expect(statement.params[0]).toBe(donor.id);
        expect(statement.params[1]).toBe('Asia/Dhaka');
      }
    });

    it('scopes a recipient to their own rows and passes the date range and page', async () => {
      const { service, statements } = createDb();
      await service.getMyStats(recipient, impactQuerySchema.parse({ from: '2026-01-01', to: '2026-03-31', page: 2, limit: 5 }));

      const history = statements().find((s) => s.sql.includes('LIMIT $5 OFFSET $6'))!;
      expect(history.sql).toContain('h.recipient_id = $1');
      expect(history.sql).toContain('dorg.name AS counterparty_org_name');
      expect(history.params).toEqual([recipient.id, 'Asia/Dhaka', '2026-01-01', '2026-03-31', 5, 5]);
    });

    it('falls back to the person’s name when the counterparty has no organization', async () => {
      const { service } = createDb({
        history: [historyRow(1, { counterparty_org_name: null, counterparty_name: 'Rahim', counterparty_registration: null })],
      });
      const result = await service.getMyStats(recipient, impactQuerySchema.parse({}));
      expect(result.history.items[0]!.counterparty).toEqual({ userId: recipient.id, name: 'Rahim', registrationNumber: null });
    });

    it('is not available to admins', async () => {
      const { service } = createDb();
      await expect(service.getMyStats(adminUser, impactQuerySchema.parse({}))).rejects.toThrow(ForbiddenException);
    });

    it('rejects a reversed date range', () => {
      expect(() => new ZodValidationPipe(impactQuerySchema).transform({ from: '2026-02-01', to: '2026-01-01' })).toThrow(
        BadRequestException,
      );
    });
  });

  describe('Public totals (FR-52)', () => {
    it('maps the RPC totals and caches them for five minutes', async () => {
      vi.useFakeTimers();
      const { service, statements } = createDb();

      const first = await service.getPublicStats();
      expect(first).toEqual({ totalMealsShared: 1250.5, totalKgSaved: 480.25, totalHandovers: 64, activeRecipientOrgs: 12 });

      vi.advanceTimersByTime(4 * 60_000);
      await service.getPublicStats();
      expect(statements()).toHaveLength(1);

      vi.advanceTimersByTime(61_000);
      await service.getPublicStats();
      expect(statements()).toHaveLength(2);
    });
  });

  describe('Donation summary PDF (FR-51)', () => {
    it('returns a non-empty PDF attachment for the chosen period', async () => {
      const { db, statements } = createDb();
      const controller = new ImpactController(new ImpactService(db));
      const query = new ZodValidationPipe(impactReceiptQuerySchema).transform({ from: '2026-01-01', to: '2026-12-31' });

      const file = await controller.getReceipt(donor, query);

      expect(file).toBeInstanceOf(StreamableFile);
      const headers = file.getHeaders();
      expect(headers.type).toBe('application/pdf');
      expect(headers.disposition).toBe('attachment; filename="shareplate-donation-summary-2026-01-01-to-2026-12-31.pdf"');
      expect(Number(headers.length)).toBeGreaterThan(1000);

      const history = statements().find((s) => s.sql.includes('h.donor_id = $1'))!;
      expect(history.params).toEqual([donor.id, 'Asia/Dhaka', '2026-01-01', '2026-12-31']);
    });

    it('renders a %PDF document and adds pages for long periods', async () => {
      const { service } = createDb({ history: Array.from({ length: 60 }, (_, i) => historyRow(i)) });
      const { pdf } = await service.getDonationSummaryPdf(donor, { from: '2026-01-01', to: '2026-12-31' });

      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      const pages = pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? [];
      expect(pages.length).toBeGreaterThan(1);
    });

    it('is for Donors only', async () => {
      const { service } = createDb();
      await expect(service.getDonationSummaryPdf(recipient, { from: '2026-01-01', to: '2026-12-31' })).rejects.toThrow(
        ForbiddenException,
      );
    });

    it('rejects a period longer than 366 days', () => {
      expect(() =>
        new ZodValidationPipe(impactReceiptQuerySchema).transform({ from: '2026-01-01', to: '2027-03-01' }),
      ).toThrow(BadRequestException);
    });
  });
});

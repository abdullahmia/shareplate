import { BadRequestException, ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { registerSchema } from '@shareplate/validations';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { SupabaseAuthGuard } from '../src/common/guards/supabase-auth.guard';
import { ZodValidationPipe } from '../src/common/pipes/zod-validation.pipe';
import { DatabaseService } from '../src/database/database.service';
import { HealthController } from '../src/modules/health/health.controller';
import { HealthService } from '../src/modules/health/health.service';
import {
  createDatabaseService,
  createTestDatabase,
  createTestUser,
  type TestDatabase,
} from './support/test-database';

function createMockContext(opts: {
  headers?: Record<string, string | undefined>;
  user?: unknown;
}): ExecutionContext {
  const req = {
    headers: opts.headers ?? {},
    user: opts.user,
  };
  return {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({
      getRequest: () => req,
      getResponse: () => ({}),
      getNext: () => ({}),
    }),
  } as unknown as ExecutionContext;
}

describe('Spec 01 Backend Foundation Tests', () => {
  describe('ZodValidationPipe', () => {
    const pipe = new ZodValidationPipe(registerSchema);

    it('transforms valid registration payload', () => {
      const valid = {
        name: 'Asha Shelter',
        email: 'asha@shelter.org',
        password: 'Password123!',
        role: 'recipient' as const,
        termsAccepted: true as const,
      };
      expect(pipe.transform(valid)).toEqual(valid);
    });

    it('throws BadRequestException with structured field errors on invalid payload', () => {
      expect(() =>
        pipe.transform({
          name: 'A',
          password: '123',
          role: 'donor',
          termsAccepted: false,
        }),
      ).toThrow(BadRequestException);
    });
  });

  describe('SupabaseAuthGuard (NFR-09)', () => {
    let database: TestDatabase;
    beforeAll(async () => {
      database = await createTestDatabase();
    }, 30_000);
    afterAll(() => database.close());
    beforeEach(() => database.reset());

    it('allows @Public() routes without Authorization header', async () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(true),
      } as unknown as Reflector;
      const db = {} as unknown as DatabaseService;
      const guard = new SupabaseAuthGuard(reflector, db);

      await expect(guard.canActivate(createMockContext({}))).resolves.toBe(true);
    });

    it('rejects missing Bearer token with UnauthorizedException', async () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const db = {} as unknown as DatabaseService;
      const guard = new SupabaseAuthGuard(reflector, db);

      await expect(guard.canActivate(createMockContext({}))).rejects.toThrow(
        UnauthorizedException,
      );
    });

    it('rejects invalid/expired JWT with UnauthorizedException', async () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const db = {
        supabaseAdmin: {
          auth: {
            getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: new Error('expired') }),
          },
        },
      } as unknown as DatabaseService;
      const guard = new SupabaseAuthGuard(reflector, db);

      await expect(
        guard.canActivate(createMockContext({ headers: { authorization: 'Bearer invalid-jwt' } })),
      ).rejects.toThrow(UnauthorizedException);
    });

    const DONOR_ID = '0d0d0d0d-0000-4000-8000-000000000001';

    function guardWithAccount(userMetadata: Record<string, unknown>) {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const db = createDatabaseService(database, {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: {
              user: { id: DONOR_ID, email: 'donor@shareplate.org', user_metadata: userMetadata },
            },
            error: null,
          }),
        },
      });
      return new SupabaseAuthGuard(reflector, db);
    }

    const createDonor = (status: 'active' | 'suspended' = 'active') =>
      createTestUser(database, {
        id: DONOR_ID,
        name: 'Green Kitchen',
        email: 'donor@shareplate.org',
        role: 'donor',
        status,
      });

    it('attaches authenticated user when Supabase JWT is valid', async () => {
      await createDonor();
      const guard = guardWithAccount({ name: 'Green Kitchen', role: 'donor' });
      const ctx = createMockContext({ headers: { authorization: 'Bearer valid-jwt' } });

      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      const req = ctx.switchToHttp().getRequest<{ user: Record<string, unknown> }>();
      expect(req.user).toEqual({
        id: DONOR_ID,
        email: 'donor@shareplate.org',
        phone: null,
        name: 'Green Kitchen',
        role: 'donor',
        status: 'active',
        language: 'en',
        organizationId: null,
        organizationVerificationStatus: null,
      });
    });

    it('takes role from public.users, ignoring a role forged into user_metadata', async () => {
      await createDonor();
      const guard = guardWithAccount({ role: 'admin', status: 'active' });
      const ctx = createMockContext({ headers: { authorization: 'Bearer forged-metadata-jwt' } });

      await expect(guard.canActivate(ctx)).resolves.toBe(true);
      const req = ctx.switchToHttp().getRequest<{ user: { role: string } }>();
      expect(req.user.role).toBe('donor');
    });

    it('takes status from public.users, so a suspended account is blocked despite metadata', async () => {
      await createDonor('suspended');
      const guard = guardWithAccount({ status: 'active' });

      await expect(
        guard.canActivate(createMockContext({ headers: { authorization: 'Bearer valid-jwt' } })),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects a valid token that has no public.users account', async () => {
      const guard = guardWithAccount({ role: 'admin' });

      await expect(
        guard.canActivate(createMockContext({ headers: { authorization: 'Bearer valid-jwt' } })),
      ).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('RolesGuard (FR-04)', () => {
    it('allows user with matching role', () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(['admin']),
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);
      const ctx = createMockContext({ user: { id: '1', role: 'admin' } });
      expect(guard.canActivate(ctx)).toBe(true);
    });

    it('rejects user whose role does not match required roles with ForbiddenException', () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(['admin']),
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);
      const ctx = createMockContext({ user: { id: '1', role: 'donor' } });
      expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
    });
  });

  describe('HealthController (/api/v1/health)', () => {
    it('returns 200 health payload with database status up', async () => {
      const db = {
        checkHealth: vi.fn().mockResolvedValue({ status: 'up', latencyMs: 3 }),
      } as unknown as DatabaseService;
      const service = new HealthService(db);
      const controller = new HealthController(service);

      const res = await controller.check();
      expect(res.status).toBe('ok');
      expect(res.database).toBe('up');
    });
  });

  describe('Migration 0001 RLS Verification (NFR-12)', () => {
    it('enables ROW LEVEL SECURITY on every table created in 0001_extensions_and_enums.sql', () => {
      const migrationPath = path.resolve(
        __dirname,
        '../../../supabase/migrations/0001_extensions_and_enums.sql',
      );
      const sql = fs.readFileSync(migrationPath, 'utf8');
      const tables = ['food_categories', 'allergen_tags', 'measurement_units', 'areas'];
      for (const table of tables) {
        expect(sql).toContain(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY;`);
      }
    });
  });
});

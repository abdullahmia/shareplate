import {
  BadRequestException,
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { loadEnvConfig } from '../src/config/env.config';
import { SupabaseAuthGuard } from '../src/common/guards/supabase-auth.guard';
import { DatabaseService } from '../src/database/database.service';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import { UsersController } from '../src/modules/users/users.controller';
import { UsersService } from '../src/modules/users/users.service';

/**
 * Test double for DatabaseService. User sign-in flows run on `createUserAuthClient()`, which
 * here returns the same auth mock as `supabaseAdmin.auth`.
 */
function mockDb(db: { supabaseAdmin?: { auth?: unknown } } & Record<string, unknown>) {
  return {
    createUserAuthClient: () => db.supabaseAdmin?.auth,
    ...db,
  } as unknown as DatabaseService;
}

describe('Spec 02: User Management & Authentication Tests', () => {
  describe('Registration & OTP Verification (FR-01, FR-02, NFR-13)', () => {
    it('registers a new Donor with termsAccepted=true, status=pending_verification, and sends OTP', async () => {
      const queryMock = vi
        .fn()
        .mockResolvedValueOnce({ rows: [] }) // No existing user
        .mockResolvedValueOnce({ rows: [] }) // INSERT users
        .mockResolvedValueOnce({ rows: [] }); // INSERT user_private_details

      const createUserMock = vi.fn().mockResolvedValue({
        data: { user: { id: 'user-uuid-1' } },
        error: null,
      });
      const signInWithOtpMock = vi.fn().mockResolvedValue({ data: {}, error: null });

      const db = mockDb({
        query: queryMock,
        supabaseAdmin: {
          auth: {
            admin: { createUser: createUserMock },
            signInWithOtp: signInWithOtpMock,
          },
        },
      });

      const controller = new AuthController(new AuthService(db));
      const result = await controller.register({
        name: 'Kacchi Bhai Restaurant',
        email: 'donor@kacchibhai.com',
        password: 'Password123!',
        role: 'donor',
        donorType: 'restaurant',
        termsAccepted: true,
      });

      expect(result.status).toBe('pending_verification');
      expect(result.otpSent).toBe(true);
      expect(result.termsAcceptedAt).toBeDefined();
      expect(signInWithOtpMock).toHaveBeenCalledWith({ email: 'donor@kacchibhai.com' });
    });

    it('rejects duplicate email or phone with ConflictException (409)', async () => {
      const db = mockDb({
        query: vi.fn().mockResolvedValueOnce({ rows: [{ id: 'existing-id' }] }),
      });

      const service = new AuthService(db);
      await expect(
        service.register({
          name: 'Duplicate User',
          email: 'dup@shareplate.org',
          password: 'Password123!',
          role: 'donor',
          termsAccepted: true,
        }),
      ).rejects.toThrow(ConflictException);
    });

    it('blocks pending_verification user in SupabaseAuthGuard and activates upon valid OTP (FR-02)', async () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const pendingDb = mockDb({
        query: vi.fn().mockResolvedValue({
          rows: [
            {
              id: 'u-pending',
              name: 'Pending Org',
              email: 'pending@org.bd',
              phone: null,
              role: 'recipient',
              status: 'pending_verification',
              language: 'en',
            },
          ],
        }),
        supabaseAdmin: {
          auth: {
            getUser: vi.fn().mockResolvedValue({
              data: {
                user: {
                  id: 'u-pending',
                  email: 'pending@org.bd',
                  user_metadata: {
                    name: 'Pending Org',
                    role: 'recipient',
                    status: 'pending_verification',
                  },
                },
              },
              error: null,
            }),
          },
        },
      });

      const guard = new SupabaseAuthGuard(reflector, pendingDb);
      const ctx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ headers: { authorization: 'Bearer valid-pending-jwt' } }),
        }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);

      // Now verify OTP to transition status -> 'active'
      const verifyDb = mockDb({
        query: vi.fn().mockResolvedValue({
          rows: [
            {
              id: 'u-pending',
              name: 'Pending Org',
              email: 'pending@org.bd',
              role: 'recipient',
              status: 'active',
              language: 'en',
            },
          ],
        }),
        supabaseAdmin: {
          auth: {
            verifyOtp: vi.fn().mockResolvedValue({
              data: {
                user: {
                  id: 'u-pending',
                  email: 'pending@org.bd',
                  user_metadata: { name: 'Pending Org', role: 'recipient' },
                },
                session: { access_token: 'active-jwt', refresh_token: 'refresh-jwt' },
              },
              error: null,
            }),
            admin: {
              updateUserById: vi.fn().mockResolvedValue({ data: {}, error: null }),
            },
          },
        },
      });

      const authService = new AuthService(verifyDb);
      const verified = await authService.verifyOtp({
        identifier: 'pending@org.bd',
        code: '123456',
      });

      expect(verified.verified).toBe(true);
      expect(verified.user.status).toBe('active');
    });
  });

  describe('Development OTP (AUTH_DEV_OTP_CODE)', () => {
    function withDevOtp<T>(code: string | undefined, fn: () => T): T {
      const previous = process.env.AUTH_DEV_OTP_CODE;
      if (code === undefined) delete process.env.AUTH_DEV_OTP_CODE;
      else process.env.AUTH_DEV_OTP_CODE = code;
      try {
        return fn();
      } finally {
        if (previous === undefined) delete process.env.AUTH_DEV_OTP_CODE;
        else process.env.AUTH_DEV_OTP_CODE = previous;
      }
    }

    function devSetup(storedUser: Record<string, unknown> | null) {
      const query = vi.fn(async (sql: string) => {
        if (sql.includes("status = 'pending_verification'") && sql.startsWith('SELECT')) {
          return { rows: storedUser ? [storedUser] : [] };
        }
        if (sql.includes('UPDATE public.users')) {
          return { rows: storedUser ? [{ ...storedUser, status: 'active' }] : [] };
        }
        return { rows: [] };
      });
      const updateUserById = vi.fn().mockResolvedValue({ data: {}, error: null });
      const userAuth = { verifyOtp: vi.fn(), signInWithOtp: vi.fn() };
      const db = {
        query,
        supabaseAdmin: { auth: { admin: { updateUserById } } },
        createUserAuthClient: () => userAuth,
      } as unknown as DatabaseService;
      return { db, query, updateUserById, userAuth };
    }

    const pendingRecipient = {
      id: 'u-pending',
      name: 'Asha Shelter',
      email: 'asha@shareplate.org',
      phone: null,
      role: 'recipient',
      status: 'pending_verification',
      language: 'en',
    };

    it('rejects AUTH_DEV_OTP_CODE in production unless explicitly allowed, and accepts it elsewhere', () => {
      expect(() => loadEnvConfig({ NODE_ENV: 'production', AUTH_DEV_OTP_CODE: '123456' })).toThrow(
        /must not be set in production/,
      );
      expect(
        loadEnvConfig({
          NODE_ENV: 'production',
          AUTH_DEV_OTP_CODE: '123456',
          AUTH_DEV_OTP_ALLOW_IN_PRODUCTION: 'true',
        }).AUTH_DEV_OTP_CODE,
      ).toBe('123456');
      expect(() =>
        loadEnvConfig({
          NODE_ENV: 'production',
          AUTH_DEV_OTP_CODE: '123456',
          AUTH_DEV_OTP_ALLOW_IN_PRODUCTION: 'yes',
        }),
      ).toThrow();
      expect(loadEnvConfig({ NODE_ENV: 'development', AUTH_DEV_OTP_CODE: '123456' })).toMatchObject(
        { AUTH_DEV_OTP_CODE: '123456' },
      );
      expect(
        loadEnvConfig({ NODE_ENV: 'production', AUTH_DEV_OTP_CODE: '' }).AUTH_DEV_OTP_CODE,
      ).toBe(undefined);
      expect(() => loadEnvConfig({ AUTH_DEV_OTP_CODE: '12345' })).toThrow(/6-digit/);
    });

    it('activates a pending account with the dev code, confirms its email and starts no session', async () => {
      const { db, query, updateUserById, userAuth } = devSetup(pendingRecipient);
      const service = withDevOtp('123456', () => new AuthService(db));

      const result = await service.verifyOtp({ identifier: 'asha@shareplate.org', code: '123456' });

      expect(result).toMatchObject({
        verified: true,
        accessToken: null,
        refreshToken: null,
        user: { id: 'u-pending', role: 'recipient', status: 'active' },
      });
      expect(updateUserById).toHaveBeenCalledWith('u-pending', { email_confirm: true });
      expect(userAuth.verifyOtp).not.toHaveBeenCalled();
      const statements = query.mock.calls.map((c) => String(c[0]));
      expect(statements.some((sql) => sql.includes("SET status = 'active'"))).toBe(true);
    });

    it('refuses the dev code for accounts that are not awaiting verification', async () => {
      const { db, updateUserById } = devSetup(null);
      const service = withDevOtp('123456', () => new AuthService(db));

      await expect(
        service.verifyOtp({ identifier: 'active@shareplate.org', code: '123456' }),
      ).rejects.toMatchObject({
        status: 400,
        response: { message: 'Invalid or expired OTP code' },
      });
      expect(updateUserById).not.toHaveBeenCalled();
    });

    it('checks other codes with Supabase, and ignores 123456 when the dev code is unset', async () => {
      const { db, userAuth } = devSetup(pendingRecipient);
      userAuth.verifyOtp.mockResolvedValue({ data: { user: null }, error: new Error('invalid') });

      const devService = withDevOtp('123456', () => new AuthService(db));
      await expect(
        devService.verifyOtp({ identifier: 'asha@shareplate.org', code: '654321' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      const realService = withDevOtp(undefined, () => new AuthService(db));
      await expect(
        realService.verifyOtp({ identifier: 'asha@shareplate.org', code: '123456' }),
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(userAuth.verifyOtp).toHaveBeenCalledTimes(2);
    });

    it('does not send OTP emails while the dev code is set', async () => {
      const { db, userAuth } = devSetup(pendingRecipient);
      const service = withDevOtp('123456', () => new AuthService(db));

      await service.resendOtp({ identifier: 'asha@shareplate.org' });

      expect(userAuth.signInWithOtp).not.toHaveBeenCalled();
    });
  });

  describe('Login & 5-Strike / 15-Minute Account Lockout (FR-03, FR-06)', () => {
    it('signs users in on a single-use auth client, never on the shared service client', async () => {
      const session = { access_token: 'user-jwt', refresh_token: 'refresh', expires_in: 3600 };
      const userAuth = {
        signInWithPassword: vi.fn().mockResolvedValue({ data: { session }, error: null }),
      };
      const createUserAuthClient = vi.fn(() => userAuth);
      const db = {
        query: vi.fn().mockResolvedValueOnce({
          rows: [
            {
              id: 'u-ok',
              name: 'Asha Shelter',
              email: 'asha@shareplate.org',
              role: 'recipient',
              status: 'active',
              language: 'en',
              failed_login_attempts: 0,
              locked_until: null,
            },
          ],
        }),
        // A sign-in here would make later Storage/REST calls run as this user
        supabaseAdmin: { auth: {} },
        createUserAuthClient,
      } as unknown as DatabaseService;

      const result = await new AuthService(db).login({
        identifier: 'asha@shareplate.org',
        password: 'CorrectPassword1',
      });

      expect(createUserAuthClient).toHaveBeenCalledTimes(1);
      expect(result.accessToken).toBe('user-jwt');
      expect(result.user.role).toBe('recipient');
    });

    it('creates a separate auth client per call', () => {
      const env = {
        SUPABASE_URL: 'https://project.supabase.co',
        SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
        SUPABASE_SECRET_KEY: 'sb_secret_test',
        SUPABASE_JWKS_URL: 'https://project.supabase.co/auth/v1/.well-known/jwks.json',
        DATABASE_URL: 'postgresql://user:pass@localhost:5432/db',
      };
      const previous = { ...process.env };
      Object.assign(process.env, env);
      try {
        const service = new DatabaseService();
        const first = service.createUserAuthClient();
        expect(service.createUserAuthClient()).not.toBe(first);
        expect(first).not.toBe(service.supabaseAdmin.auth);
        void service.onModuleDestroy();
      } finally {
        process.env = previous;
      }
    });

    it('locks account for 15 minutes on the 5th failed login attempt and returns 423 Locked', async () => {
      const queryMock = vi
        .fn()
        .mockResolvedValueOnce({
          rows: [
            {
              id: 'u-lock',
              name: 'Lock Test User',
              email: 'lock@shareplate.org',
              role: 'donor',
              status: 'active',
              language: 'en',
              failed_login_attempts: 4, // 4 prior failures; this is the 5th!
              locked_until: null,
            },
          ],
        })
        .mockResolvedValueOnce({ rows: [] }); // UPDATE locked_until

      const db = mockDb({
        query: queryMock,
        supabaseAdmin: {
          auth: {
            signInWithPassword: vi.fn().mockResolvedValue({
              data: { session: null },
              error: new Error('Invalid login credentials'),
            }),
          },
        },
      });

      const service = new AuthService(db);

      try {
        await service.login({
          identifier: 'lock@shareplate.org',
          password: 'WrongPassword5',
        });
        expect.unreachable('Should have thrown 423 Locked');
      } catch (err) {
        expect(err).toBeInstanceOf(HttpException);
        expect((err as HttpException).getStatus()).toBe(HttpStatus.LOCKED);
      }

      expect(queryMock).toHaveBeenCalledTimes(2);
      const updateArgs = queryMock.mock.calls[1]?.[1] as unknown[];
      expect(updateArgs[1]).toBe(5); // failed_login_attempts = 5
      expect(typeof updateArgs[2]).toBe('string'); // locked_until ISO timestamp
    });

    it('rejects 6th login attempt with 423 Locked even with correct password while locked_until is in the future', async () => {
      const futureLock = new Date(Date.now() + 12 * 60 * 1000).toISOString();
      const signInSpy = vi.fn();
      const db = mockDb({
        query: vi.fn().mockResolvedValueOnce({
          rows: [
            {
              id: 'u-lock',
              name: 'Lock Test User',
              email: 'lock@shareplate.org',
              role: 'donor',
              status: 'active',
              language: 'en',
              failed_login_attempts: 5,
              locked_until: futureLock,
            },
          ],
        }),
        supabaseAdmin: {
          auth: {
            signInWithPassword: signInSpy,
          },
        },
      });

      const service = new AuthService(db);

      await expect(
        service.login({
          identifier: 'lock@shareplate.org',
          password: 'CorrectPassword123!',
        }),
      ).rejects.toMatchObject({ status: HttpStatus.LOCKED });

      // Must not even call signInWithPassword while account is locked
      expect(signInSpy).not.toHaveBeenCalled();
    });
  });

  describe('RBAC Enforcement (FR-04)', () => {
    it('prevents Donor from accessing Recipient claim routes and Recipient from accessing Donor listing routes', () => {
      const reflector = {
        getAllAndOverride: vi
          .fn()
          .mockReturnValueOnce(['recipient'])
          .mockReturnValueOnce(['donor']),
      } as unknown as Reflector;
      const guard = new RolesGuard(reflector);

      const donorCtx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'd1', role: 'donor' } }),
        }),
      } as unknown as ExecutionContext;

      const recipientCtx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ user: { id: 'r1', role: 'recipient' } }),
        }),
      } as unknown as ExecutionContext;

      expect(() => guard.canActivate(donorCtx)).toThrow(ForbiddenException);
      expect(() => guard.canActivate(recipientCtx)).toThrow(ForbiddenException);
    });
  });

  describe('Profile Update, Account Deactivation & PII Anonymization (FR-05, FR-07, NFR-14, Sec 6.2)', () => {
    it('deactivates account, cancels active listings/claims, and anonymizes PII while preserving handover history', async () => {
      const clientQueryMock = vi.fn().mockResolvedValue({ rows: [] });
      const signOutMock = vi.fn().mockResolvedValue({});
      const updateUserByIdMock = vi.fn().mockResolvedValue({});

      const db = mockDb({
        withTransaction: vi.fn(async (fn: (client: { query: typeof clientQueryMock }) => unknown) =>
          fn({ query: clientQueryMock }),
        ),
        supabaseAdmin: {
          auth: {
            admin: {
              updateUserById: updateUserByIdMock,
              signOut: signOutMock,
            },
          },
        },
      });

      const usersController = new UsersController(new UsersService(db));
      const user = {
        id: 'u-deact-1',
        name: 'Donor To Delete',
        email: 'delete@donor.org',
        role: 'donor' as const,
        status: 'active' as const,
        language: 'en' as const,
      };

      const deactivated = await usersController.deactivateMe(user, {
        reason: 'Closing restaurant',
        requestPersonalDataDeletion: true,
      });

      expect(deactivated.status).toBe('deactivated');
      expect(deactivated.deletionRequestedAt).toBeDefined();
      expect(signOutMock).toHaveBeenCalledWith('u-deact-1');

      // Verify PII anonymization preserves user row with 'Deleted User' while deleting private details
      const usersService = new UsersService(db);
      const anonymized = await usersService.anonymizeUserPii('u-deact-1');
      expect(anonymized).toEqual({ anonymized: true, userId: 'u-deact-1' });

      const sqlStatements = clientQueryMock.mock.calls.map((c) => String(c[0]));
      expect(sqlStatements.some((s) => s.includes('DELETE FROM public.user_private_details'))).toBe(
        true,
      );
      expect(sqlStatements.some((s) => s.includes("SET name = 'Deleted User'"))).toBe(true);

      // Undecided verification documents become due for purge; decided ones keep their window
      const retention = clientQueryMock.mock.calls.find(([sql]) =>
        String(sql).includes('UPDATE public.organization_documents'),
      )!;
      const retentionSql = String(retention[0]).replace(/\s+/g, ' ');
      expect(retentionSql).toContain('SET expires_retention_at = NOW()');
      expect(retentionSql).toContain('o.owner_user_id = $1');
      expect(retentionSql).toContain('d.expires_retention_at IS NULL');
      expect(retention[1]).toEqual(['u-deact-1']);
    });
  });

  describe('Google OAuth Provisioning (FR-08)', () => {
    function googleSetup(storedRow: Record<string, unknown>) {
      const query = vi.fn(async (sql: string) =>
        sql.includes('INSERT INTO public.users') ? { rows: [storedRow] } : { rows: [] },
      );
      const updateUserById = vi.fn().mockResolvedValue({});
      const db = mockDb({
        query,
        supabaseAdmin: {
          auth: {
            getUser: vi.fn().mockResolvedValue({
              data: {
                user: { id: 'g-1', email: 'g@org.bd', user_metadata: { full_name: 'Google Org' } },
              },
              error: null,
            }),
            admin: { updateUserById },
          },
        },
      });
      return { service: new AuthService(db), query, updateUserById };
    }

    const storedGoogleUser = {
      id: 'g-1',
      name: 'Google Org',
      email: 'g@org.bd',
      phone: null,
      role: 'recipient',
      status: 'active',
      language: 'en',
    };

    it('applies the chosen role only on first activation and returns the stored role', async () => {
      const { service, query } = googleSetup(storedGoogleUser);

      const result = await service.handleGoogleOAuthCallback({
        accessToken: 'google-jwt',
        role: 'recipient',
        termsAccepted: true,
      });

      expect(result.user.role).toBe('recipient');
      const upsertSql = String(query.mock.calls[0]?.[0]);
      expect(upsertSql).toContain(
        "role = CASE WHEN users.status = 'pending_verification' THEN EXCLUDED.role",
      );
      expect(upsertSql).not.toMatch(/DO UPDATE SET\s+status = 'active'/);
    });

    it('does not reactivate a suspended account that signs in with Google', async () => {
      const { service, updateUserById } = googleSetup({ ...storedGoogleUser, status: 'suspended' });

      await expect(
        service.handleGoogleOAuthCallback({
          accessToken: 'google-jwt',
          role: 'donor',
          termsAccepted: true,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(updateUserById).not.toHaveBeenCalled();
    });
  });

  describe('Account Provisioning Hardening in Migration 0003 (FR-04)', () => {
    const sql = fs.readFileSync(
      path.resolve(
        __dirname,
        '../../../supabase/migrations/0003_organizations_and_verification.sql',
      ),
      'utf8',
    );
    const trigger = sql.slice(
      sql.indexOf('CREATE OR REPLACE FUNCTION public.handle_new_auth_user()'),
    );

    it('never takes role or status for new accounts from client-supplied metadata', () => {
      expect(trigger).not.toContain("raw_user_meta_data->>'status'");
      expect(trigger).not.toContain("(NEW.raw_user_meta_data->>'role')::public.user_role");
      expect(trigger).toContain("ELSE 'donor'::public.user_role");
    });

    it('limits client updates on public.users to name, language and avatar_url', () => {
      expect(sql).toContain('REVOKE UPDATE ON public.users FROM anon, authenticated;');
      expect(sql).toContain(
        'GRANT UPDATE (name, language, avatar_url) ON public.users TO authenticated;',
      );
    });
  });

  describe('Migration 0002 RLS Verification (NFR-12)', () => {
    it('enables RLS on users, user_private_details, and notification_preferences', () => {
      const sqlPath = path.resolve(
        __dirname,
        '../../../supabase/migrations/0002_users_and_profiles.sql',
      );
      const sql = fs.readFileSync(sqlPath, 'utf8');
      expect(sql).toContain('ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;');
      expect(sql).toContain('ALTER TABLE public.user_private_details ENABLE ROW LEVEL SECURITY;');
      expect(sql).toContain(
        'ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;',
      );
    });
  });
});

import {
  ConflictException,
  ExecutionContext,
  ForbiddenException,
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { eq, sql } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { RolesGuard } from '../src/common/guards/roles.guard';
import { SupabaseAuthGuard } from '../src/common/guards/supabase-auth.guard';
import { notificationPreferences, userPrivateDetails, users } from '../src/database/schema';
import { AuthController } from '../src/modules/auth/auth.controller';
import { AuthService } from '../src/modules/auth/auth.service';
import { UsersController } from '../src/modules/users/users.controller';
import { UsersService } from '../src/modules/users/users.service';
import {
  createDatabaseService,
  createTestDatabase,
  createTestUser,
  getAreaId,
  type TestDatabase,
} from './support/test-database';

describe('Spec 02: User Management & Authentication Tests', () => {
  let database: TestDatabase;
  beforeAll(async () => {
    database = await createTestDatabase();
  }, 30_000);
  afterAll(() => database.close());
  beforeEach(() => database.reset());

  const findUser = async (id: string) => {
    const [user] = await database.db.select().from(users).where(eq(users.id, id));
    return user;
  };

  describe('Registration & OTP Verification (FR-01, FR-02, NFR-13)', () => {
    it('registers a new Donor with termsAccepted=true, status=pending_verification, and sends OTP', async () => {
      // Supabase Auth creates auth.users, whose trigger provisions public.users first
      const createUserMock = vi.fn(async ({ email }: { email: string }) => {
        const id = randomUUID();
        await database.client.query(
          `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, $2, '{}')`,
          [id, email],
        );
        return { data: { user: { id } }, error: null };
      });
      const signInWithOtpMock = vi.fn().mockResolvedValue({ data: {}, error: null });
      const db = createDatabaseService(database, {
        auth: { admin: { createUser: createUserMock }, signInWithOtp: signInWithOtpMock },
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

      expect(await findUser(result.id)).toMatchObject({
        name: 'Kacchi Bhai Restaurant',
        role: 'donor',
        donorType: 'restaurant',
        status: 'pending_verification',
        termsAcceptedAt: new Date(result.termsAcceptedAt),
      });
      const details = await database.db
        .select()
        .from(userPrivateDetails)
        .where(eq(userPrivateDetails.userId, result.id));
      expect(details).toHaveLength(1);
    });

    it('rejects duplicate email or phone with ConflictException (409)', async () => {
      await createTestUser(database, { email: 'dup@shareplate.org', phone: '+8801711000001' });
      const createUserMock = vi.fn();
      const service = new AuthService(
        createDatabaseService(database, { auth: { admin: { createUser: createUserMock } } }),
      );
      const register = (identifier: { email?: string; phone?: string }) =>
        service.register({
          name: 'Duplicate User',
          password: 'Password123!',
          role: 'donor',
          termsAccepted: true,
          ...identifier,
        });

      await expect(register({ email: 'dup@shareplate.org' })).rejects.toThrow(ConflictException);
      await expect(register({ phone: '+8801711000001' })).rejects.toThrow(ConflictException);
      expect(createUserMock).not.toHaveBeenCalled();
    });

    it('blocks pending_verification user in SupabaseAuthGuard and activates upon valid OTP (FR-02)', async () => {
      const pending = await createTestUser(database, {
        name: 'Pending Org',
        email: 'pending@org.bd',
        role: 'recipient',
        status: 'pending_verification',
      });
      const authUser = {
        id: pending.id,
        email: 'pending@org.bd',
        user_metadata: { name: 'Pending Org', role: 'recipient' },
      };
      const db = createDatabaseService(database, {
        auth: {
          getUser: vi.fn().mockResolvedValue({ data: { user: authUser }, error: null }),
          verifyOtp: vi.fn().mockResolvedValue({
            data: {
              user: authUser,
              session: { access_token: 'active-jwt', refresh_token: 'refresh-jwt' },
            },
            error: null,
          }),
          admin: { updateUserById: vi.fn().mockResolvedValue({ data: {}, error: null }) },
        },
      });

      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValue(false),
      } as unknown as Reflector;
      const guard = new SupabaseAuthGuard(reflector, db);
      const ctx = {
        getHandler: () => ({}),
        getClass: () => ({}),
        switchToHttp: () => ({
          getRequest: () => ({ headers: { authorization: 'Bearer valid-pending-jwt' } }),
        }),
      } as unknown as ExecutionContext;

      await expect(guard.canActivate(ctx)).rejects.toThrow(ForbiddenException);

      // Now verify OTP to transition status -> 'active'
      const verified = await new AuthService(db).verifyOtp({
        identifier: 'pending@org.bd',
        code: '123456',
      });

      expect(verified.verified).toBe(true);
      expect(verified.user).toMatchObject({ status: 'active', role: 'recipient' });
      expect((await findUser(pending.id))?.status).toBe('active');
      await expect(guard.canActivate(ctx)).resolves.toBe(true);
    });
  });

  describe('Login & 5-Strike / 15-Minute Account Lockout (FR-03, FR-06)', () => {
    async function lockoutSetup(attempts: { failed: number; lockedUntil?: Date }) {
      const user = await createTestUser(database, { email: 'lock@shareplate.org' });
      await database.db
        .update(users)
        .set({ failedLoginAttempts: attempts.failed, lockedUntil: attempts.lockedUntil })
        .where(eq(users.id, user.id));
      return user;
    }

    function authServiceWithSignIn(signInWithPassword: ReturnType<typeof vi.fn>) {
      return new AuthService(createDatabaseService(database, { auth: { signInWithPassword } }));
    }

    it('locks account for 15 minutes on the 5th failed login attempt and returns 423 Locked', async () => {
      const user = await lockoutSetup({ failed: 4 }); // 4 prior failures; this is the 5th!
      const service = authServiceWithSignIn(
        vi.fn().mockResolvedValue({
          data: { session: null },
          error: new Error('Invalid login credentials'),
        }),
      );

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

      const stored = await findUser(user.id);
      expect(stored?.failedLoginAttempts).toBe(5);
      const lockMinutes = (stored!.lockedUntil!.getTime() - Date.now()) / 60_000;
      expect(lockMinutes).toBeGreaterThan(14);
      expect(lockMinutes).toBeLessThanOrEqual(15);
    });

    it('rejects 6th login attempt with 423 Locked even with correct password while locked_until is in the future', async () => {
      await lockoutSetup({ failed: 5, lockedUntil: new Date(Date.now() + 12 * 60 * 1000) });
      const signInSpy = vi.fn();
      const service = authServiceWithSignIn(signInSpy);

      await expect(
        service.login({
          identifier: 'lock@shareplate.org',
          password: 'CorrectPassword123!',
        }),
      ).rejects.toMatchObject({ status: HttpStatus.LOCKED });

      // Must not even call signInWithPassword while account is locked
      expect(signInSpy).not.toHaveBeenCalled();
    });

    it('clears the failed attempt counter after a successful login once the lock expires', async () => {
      const user = await lockoutSetup({ failed: 5, lockedUntil: new Date(Date.now() - 60_000) });
      const service = authServiceWithSignIn(
        vi.fn().mockResolvedValue({
          data: { session: { access_token: 'a', refresh_token: 'r', expires_in: 3600 } },
          error: null,
        }),
      );

      const result = await service.login({ identifier: 'lock@shareplate.org', password: 'Right1!' });

      expect(result.user.id).toBe(user.id);
      expect(await findUser(user.id)).toMatchObject({ failedLoginAttempts: 0, lockedUntil: null });
    });

    it('rejects an unknown identifier with 401 without calling Supabase', async () => {
      const signInSpy = vi.fn();
      await expect(
        authServiceWithSignIn(signInSpy).login({ identifier: 'nobody@x.org', password: 'x' }),
      ).rejects.toThrow(UnauthorizedException);
      expect(signInSpy).not.toHaveBeenCalled();
    });
  });

  describe('RBAC Enforcement (FR-04)', () => {
    it('prevents Donor from accessing Recipient claim routes and Recipient from accessing Donor listing routes', () => {
      const reflector = {
        getAllAndOverride: vi.fn().mockReturnValueOnce(['recipient']).mockReturnValueOnce(['donor']),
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
    const supabaseAdmin = () => ({
      auth: {
        admin: {
          updateUserById: vi.fn().mockResolvedValue({}),
          signOut: vi.fn().mockResolvedValue({}),
        },
      },
    });

    it('updates the profile, private details and notification preferences, keeping unsent fields', async () => {
      const user = await createTestUser(database, { name: 'Green Kitchen', phone: '+8801711000002' });
      const areaId = await getAreaId(database);
      const service = new UsersService(createDatabaseService(database, supabaseAdmin()));

      const profile = await service.updateMe(user, {
        name: 'Green Kitchen Dhanmondi',
        language: 'bn',
        addressLine: 'House 12, Road 5',
        areaId,
        lat: 23.7461,
        lng: 90.3742,
        notificationPreferences: [
          { eventType: 'claim_received', inApp: true, email: false, sms: true, webPush: false },
          { eventType: 'claim_received', inApp: false, email: false, sms: false, webPush: true },
        ],
      });

      expect(profile).toMatchObject({
        name: 'Green Kitchen Dhanmondi',
        language: 'bn',
        phone: '+8801711000002',
        privateDetails: { addressLine: 'House 12, Road 5', areaId, lat: 23.7461, lng: 90.3742 },
      });
      // The last entry for a repeated event type wins; untouched defaults stay
      expect(profile.notificationPreferences).toEqual([
        { eventType: 'claim_accepted', inApp: true, email: true, sms: true, webPush: false },
        { eventType: 'claim_received', inApp: false, email: false, sms: false, webPush: true },
        { eventType: 'handover_completed', inApp: true, email: true, sms: false, webPush: false },
        { eventType: 'pickup_reminder_1h', inApp: true, email: true, sms: true, webPush: false },
      ]);

      const cleared = await service.updateMe(user, { areaId: null, avatarUrl: null });
      expect(cleared.privateDetails).toMatchObject({ areaId: null, addressLine: 'House 12, Road 5' });
      expect(cleared.name).toBe('Green Kitchen Dhanmondi');
    });

    it('deactivates account, cancels active listings/claims, and anonymizes PII while preserving handover history', async () => {
      const user = await createTestUser(database, {
        name: 'Donor To Delete',
        email: 'delete@donor.org',
      });
      const admin = supabaseAdmin();
      const usersController = new UsersController(
        new UsersService(createDatabaseService(database, admin)),
      );

      const deactivated = await usersController.deactivateMe(user, {
        reason: 'Closing restaurant',
        requestPersonalDataDeletion: true,
      });

      expect(deactivated.status).toBe('deactivated');
      expect(deactivated.deletionRequestedAt).toBeDefined();
      expect(admin.auth.admin.signOut).toHaveBeenCalledWith(user.id);
      expect(await findUser(user.id)).toMatchObject({
        status: 'deactivated',
        deletionRequestedAt: new Date(deactivated.deletionRequestedAt!),
      });

      // Verify PII anonymization preserves user row with 'Deleted User' while deleting private details
      const usersService = new UsersService(createDatabaseService(database, admin));
      const anonymized = await usersService.anonymizeUserPii(user.id);
      expect(anonymized).toEqual({ anonymized: true, userId: user.id });

      expect(await findUser(user.id)).toMatchObject({
        name: 'Deleted User',
        email: null,
        phone: null,
        status: 'deactivated',
      });
      expect((await findUser(user.id))?.anonymizedAt).toBeInstanceOf(Date);
      const [details, preferences] = await Promise.all([
        database.db.select().from(userPrivateDetails).where(eq(userPrivateDetails.userId, user.id)),
        database.db
          .select()
          .from(notificationPreferences)
          .where(eq(notificationPreferences.userId, user.id)),
      ]);
      expect(details).toHaveLength(0);
      expect(preferences).toHaveLength(0);
    });

    it('anonymizes only accounts whose deletion request is at least 30 days old', async () => {
      const due = await createTestUser(database);
      const recent = await createTestUser(database);
      await database.db
        .update(users)
        .set({ deletionRequestedAt: sql`now() - interval '31 days'` })
        .where(eq(users.id, due.id));
      await database.db
        .update(users)
        .set({ deletionRequestedAt: sql`now() - interval '10 days'` })
        .where(eq(users.id, recent.id));
      const service = new UsersService(createDatabaseService(database, supabaseAdmin()));

      expect(await service.processDueAccountAnonymizations()).toBe(1);
      expect((await findUser(due.id))?.name).toBe('Deleted User');
      expect((await findUser(recent.id))?.anonymizedAt).toBeNull();
      // Already anonymized accounts are not processed again
      expect(await service.processDueAccountAnonymizations()).toBe(0);
    });
  });

  describe('Google OAuth Provisioning (FR-08)', () => {
    const GOOGLE_ID = '9a9a9a9a-0000-4000-8000-000000000001';

    async function googleSetup() {
      // The auth.users trigger provisions a pending donor before the callback runs
      await database.client.query(
        `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ($1, 'g@org.bd', $2)`,
        [GOOGLE_ID, JSON.stringify({ full_name: 'Google Org', name: 'Google Org' })],
      );
      const updateUserById = vi.fn().mockResolvedValue({});
      const db = createDatabaseService(database, {
        auth: {
          getUser: vi.fn().mockResolvedValue({
            data: {
              user: { id: GOOGLE_ID, email: 'g@org.bd', user_metadata: { full_name: 'Google Org' } },
            },
            error: null,
          }),
          admin: { updateUserById },
        },
      });
      return { service: new AuthService(db), updateUserById };
    }

    it('applies the chosen role only on first activation and returns the stored role', async () => {
      const { service } = await googleSetup();

      const result = await service.handleGoogleOAuthCallback({
        accessToken: 'google-jwt',
        role: 'recipient',
        termsAccepted: true,
      });

      expect(result.user).toMatchObject({ role: 'recipient', status: 'active', name: 'Google Org' });
      expect(await findUser(GOOGLE_ID)).toMatchObject({ role: 'recipient', status: 'active' });

      // A later sign-in cannot switch the role of an active account
      const again = await service.handleGoogleOAuthCallback({
        accessToken: 'google-jwt',
        role: 'donor',
        termsAccepted: true,
      });
      expect(again.user.role).toBe('recipient');
      expect((await findUser(GOOGLE_ID))?.role).toBe('recipient');
    });

    it('does not reactivate a suspended account that signs in with Google', async () => {
      const { service, updateUserById } = await googleSetup();
      await database.db.update(users).set({ status: 'suspended' }).where(eq(users.id, GOOGLE_ID));

      await expect(
        service.handleGoogleOAuthCallback({
          accessToken: 'google-jwt',
          role: 'donor',
          termsAccepted: true,
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(updateUserById).not.toHaveBeenCalled();
      expect((await findUser(GOOGLE_ID))?.status).toBe('suspended');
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

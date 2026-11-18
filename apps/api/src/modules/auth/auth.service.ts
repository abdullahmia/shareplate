import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ACCOUNT_LOCKOUT_MINUTES,
  type AuthenticatedUser,
  ERROR_CODES,
  MAX_FAILED_LOGIN_ATTEMPTS,
  type UserRole,
} from '@shareplate/common';
import type {
  GoogleOAuthCallbackInput,
  LoginInput,
  PasswordResetConfirmInput,
  PasswordResetRequestInput,
  RegisterInput,
  ResendOtpInput,
  VerifyOtpInput,
} from '@shareplate/validations';
import { eq, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { userPrivateDetails, users } from '../../database/schema';

@Injectable()
export class AuthService {
  constructor(private readonly databaseService: DatabaseService) {}

  async register(input: RegisterInput) {
    const { db } = this.databaseService;
    const [existing] = await db
      .select({ id: users.id })
      .from(users)
      .where(
        or(
          input.email ? eq(users.email, input.email) : undefined,
          input.phone ? eq(users.phone, input.phone) : undefined,
        ) ?? sql`false`,
      )
      .limit(1);

    if (existing) {
      throw new ConflictException({
        errorCode: ERROR_CODES.CONFLICT,
        message: 'An account with this email or phone already exists',
      });
    }

    const { data: createdAuth, error: createError } =
      await this.databaseService.supabaseAdmin.auth.admin.createUser({
        email: input.email,
        phone: input.phone,
        password: input.password,
        email_confirm: false,
        phone_confirm: false,
        user_metadata: {
          name: input.name,
          role: input.role,
          donorType: input.donorType ?? null,
          status: 'pending_verification',
          language: 'en',
        },
      });

    if (createError || !createdAuth?.user) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: createError?.message ?? 'Failed to create user account',
      });
    }

    const acceptedAt = new Date();
    const userId = createdAuth.user.id;
    // The auth.users trigger has usually provisioned the row already
    const profile = {
      name: input.name,
      role: input.role,
      donorType: input.donorType ?? null,
      termsAcceptedAt: acceptedAt,
      privacyAcceptedAt: acceptedAt,
    };

    await db
      .insert(users)
      .values({
        id: userId,
        email: input.email ?? null,
        phone: input.phone ?? null,
        status: 'pending_verification',
        language: 'en',
        ...profile,
      })
      .onConflictDoUpdate({ target: users.id, set: profile });

    await db.insert(userPrivateDetails).values({ userId }).onConflictDoNothing();

    // Trigger initial verification OTP (FR-02)
    await this.dispatchVerificationOtp(input.email ?? input.phone!);

    return {
      id: userId,
      name: input.name,
      email: input.email ?? null,
      phone: input.phone ?? null,
      role: input.role,
      donorType: input.donorType ?? null,
      status: 'pending_verification' as const,
      termsAcceptedAt: acceptedAt.toISOString(),
      privacyAcceptedAt: acceptedAt.toISOString(),
      otpSent: true,
    };
  }

  async verifyOtp(input: VerifyOtpInput) {
    const isEmail = input.identifier.includes('@');
    const verifyResult = isEmail
      ? await this.databaseService.supabaseAdmin.auth.verifyOtp({
          email: input.identifier,
          token: input.code,
          type: 'signup',
        })
      : await this.databaseService.supabaseAdmin.auth.verifyOtp({
          phone: input.identifier,
          token: input.code,
          type: 'sms',
        });

    if (verifyResult.error || !verifyResult.data?.user) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid or expired OTP code',
      });
    }

    const userId = verifyResult.data.user.id;

    const [userRow] = await this.databaseService.db
      .update(users)
      .set({ status: 'active' })
      .where(eq(users.id, userId))
      .returning();

    await this.databaseService.supabaseAdmin.auth.admin.updateUserById(userId, {
      email_confirm: isEmail ? true : undefined,
      phone_confirm: !isEmail ? true : undefined,
      user_metadata: {
        ...verifyResult.data.user.user_metadata,
        status: 'active',
      },
    });

    return {
      verified: true,
      accessToken: verifyResult.data.session?.access_token ?? null,
      refreshToken: verifyResult.data.session?.refresh_token ?? null,
      user: {
        id: userId,
        name: userRow?.name ?? (verifyResult.data.user.user_metadata?.name as string) ?? 'User',
        email: userRow?.email ?? verifyResult.data.user.email ?? null,
        phone: userRow?.phone ?? verifyResult.data.user.phone ?? null,
        role: userRow?.role ?? ((verifyResult.data.user.user_metadata?.role as UserRole) ?? 'donor'),
        status: 'active' as const,
        language: userRow?.language ?? 'en',
      },
    };
  }

  async resendOtp(input: ResendOtpInput) {
    await this.dispatchVerificationOtp(input.identifier);
    return {
      identifier: input.identifier,
      otpSent: true,
    };
  }

  async login(input: LoginInput) {
    const { db } = this.databaseService;
    const [user] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, input.identifier), eq(users.phone, input.identifier)))
      .limit(1);

    if (!user) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid credentials',
      });
    }

    // Check brute-force lockout (FR-06: 15 minutes after 5 failed attempts)
    const now = new Date();
    if (user.lockedUntil && user.lockedUntil > now) {
      const remainingMinutes = Math.max(
        1,
        Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60000),
      );
      throw new HttpException(
        {
          errorCode: ERROR_CODES.ACCOUNT_LOCKED,
          message: `Account is locked due to multiple failed login attempts. Try again in ${remainingMinutes} minute(s).`,
          details: { lockedUntil: user.lockedUntil.toISOString(), remainingMinutes },
        },
        HttpStatus.LOCKED,
      );
    }

    if (user.status === 'pending_verification') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Please verify your account with the one-time password (OTP) before signing in.',
      });
    }

    if (user.status === 'deactivated' || user.status === 'suspended' || user.status === 'banned') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: `Account is currently ${user.status}`,
      });
    }

    const isEmail = input.identifier.includes('@');
    const signInResult = await this.databaseService.supabaseAdmin.auth.signInWithPassword(
      isEmail
        ? { email: input.identifier, password: input.password }
        : { phone: input.identifier, password: input.password },
    );

    if (signInResult.error || !signInResult.data?.session) {
      const nextAttempts = user.failedLoginAttempts + 1;

      if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        const lockedUntil = new Date(Date.now() + ACCOUNT_LOCKOUT_MINUTES * 60 * 1000);
        await db
          .update(users)
          .set({ failedLoginAttempts: nextAttempts, lockedUntil })
          .where(eq(users.id, user.id));

        throw new HttpException(
          {
            errorCode: ERROR_CODES.ACCOUNT_LOCKED,
            message: `Account locked for ${ACCOUNT_LOCKOUT_MINUTES} minutes after ${MAX_FAILED_LOGIN_ATTEMPTS} failed login attempts (FR-06).`,
            details: {
              lockedUntil: lockedUntil.toISOString(),
              remainingMinutes: ACCOUNT_LOCKOUT_MINUTES,
            },
          },
          HttpStatus.LOCKED,
        );
      }

      await db
        .update(users)
        .set({ failedLoginAttempts: nextAttempts })
        .where(eq(users.id, user.id));

      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid credentials',
      });
    }

    // Reset failed attempts on successful login
    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.clearLockout(user.id);
    }

    return {
      accessToken: signInResult.data.session.access_token,
      refreshToken: signInResult.data.session.refresh_token,
      expiresIn: signInResult.data.session.expires_in,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: user.status,
        language: user.language,
      },
    };
  }

  async logout(user: AuthenticatedUser) {
    await this.databaseService.supabaseAdmin.auth.admin.signOut(user.id);
    return {
      loggedOut: true,
    };
  }

  async requestPasswordReset(input: PasswordResetRequestInput) {
    const isEmail = input.identifier.includes('@');
    if (isEmail) {
      await this.databaseService.supabaseAdmin.auth.resetPasswordForEmail(input.identifier);
    } else {
      await this.databaseService.supabaseAdmin.auth.signInWithOtp({ phone: input.identifier });
    }
    return {
      identifier: input.identifier,
      resetSent: true,
    };
  }

  async confirmPasswordReset(input: PasswordResetConfirmInput) {
    const verifyRes = await this.databaseService.supabaseAdmin.auth.verifyOtp(
      input.identifier && !input.identifier.includes('@')
        ? { phone: input.identifier, token: input.token, type: 'sms' }
        : { token_hash: input.token, type: 'recovery' },
    );

    if (verifyRes.error || !verifyRes.data?.user) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid or expired password reset token',
      });
    }

    const userId = verifyRes.data.user.id;
    await this.databaseService.supabaseAdmin.auth.admin.updateUserById(userId, {
      password: input.newPassword,
    });

    await this.clearLockout(userId);

    return {
      passwordReset: true,
    };
  }

  async handleGoogleOAuthCallback(input: GoogleOAuthCallbackInput) {
    const { data, error } = await this.databaseService.supabaseAdmin.auth.getUser(
      input.accessToken,
    );

    if (error || !data?.user) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid Google OAuth token',
      });
    }

    const authUser = data.user;
    const name =
      (authUser.user_metadata?.full_name as string) ??
      (authUser.user_metadata?.name as string) ??
      authUser.email?.split('@')[0] ??
      'Shareplat User';

    // The auth trigger normally creates the row first, as a pending donor. The chosen role is
    // applied only while the account awaits its first activation, and signing in never
    // reactivates a suspended, banned or deactivated account.
    const { db } = this.databaseService;
    const awaitingActivation = sql`${users.status} = 'pending_verification'`;
    const [userRow] = await db
      .insert(users)
      .values({
        id: authUser.id,
        name,
        email: authUser.email ?? null,
        role: input.role,
        donorType: input.donorType ?? null,
        status: 'active',
        language: 'en',
      })
      .onConflictDoUpdate({
        target: users.id,
        set: {
          role: sql`CASE WHEN ${awaitingActivation} THEN excluded.role ELSE ${users.role} END`,
          donorType: sql`CASE WHEN ${awaitingActivation} THEN excluded.donor_type ELSE ${users.donorType} END`,
          status: sql`CASE WHEN ${awaitingActivation} THEN 'active'::public.user_status ELSE ${users.status} END`,
        },
      })
      .returning();

    if (userRow?.status !== 'active') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: `Account is currently ${userRow?.status}`,
      });
    }

    await db.insert(userPrivateDetails).values({ userId: authUser.id }).onConflictDoNothing();

    await this.databaseService.supabaseAdmin.auth.admin.updateUserById(authUser.id, {
      user_metadata: {
        ...authUser.user_metadata,
        name,
        role: userRow.role,
        status: 'active',
      },
    });

    return {
      accessToken: input.accessToken,
      user: {
        id: authUser.id,
        name: userRow.name,
        email: userRow.email ?? authUser.email ?? null,
        phone: userRow.phone,
        role: userRow.role,
        status: 'active' as const,
        language: userRow.language,
      },
    };
  }

  private async clearLockout(userId: string): Promise<void> {
    await this.databaseService.db
      .update(users)
      .set({ failedLoginAttempts: 0, lockedUntil: null })
      .where(eq(users.id, userId));
  }

  private async dispatchVerificationOtp(identifier: string): Promise<void> {
    const isEmail = identifier.includes('@');
    if (isEmail) {
      await this.databaseService.supabaseAdmin.auth.signInWithOtp({ email: identifier });
    } else {
      await this.databaseService.supabaseAdmin.auth.signInWithOtp({ phone: identifier });
    }
  }
}

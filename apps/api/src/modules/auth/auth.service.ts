import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import {
  ACCOUNT_LOCKOUT_MINUTES,
  type AuthenticatedUser,
  ERROR_CODES,
  MAX_FAILED_LOGIN_ATTEMPTS,
  type SupportedLocale,
  type UserRole,
  type UserStatus,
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
import { loadEnvConfig } from '../../config/env.config';
import { DatabaseService } from '../../database/database.service';

export interface UserRow {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: UserRole;
  donor_type: string | null;
  status: UserStatus;
  language: SupportedLocale;
  failed_login_attempts: number;
  locked_until: string | Date | null;
  terms_accepted_at: string | Date;
  privacy_accepted_at: string | Date;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  /** Fixed development OTP, see `AUTH_DEV_OTP_CODE` in env.config. */
  private readonly devOtpCode = loadEnvConfig().AUTH_DEV_OTP_CODE ?? null;

  constructor(private readonly databaseService: DatabaseService) {
    if (this.devOtpCode && loadEnvConfig().NODE_ENV === 'production') {
      this.logger.warn(
        'AUTH_DEV_OTP_CODE is active in production: no verification OTPs are sent and anyone ' +
          'with the code can activate pending accounts',
      );
    }
  }

  async register(input: RegisterInput) {
    const existing = await this.databaseService.query<{ id: string }>(
      `SELECT id FROM public.users
       WHERE ($1::text IS NOT NULL AND email = $1)
          OR ($2::text IS NOT NULL AND phone = $2)
       LIMIT 1`,
      [input.email ?? null, input.phone ?? null],
    );

    if (existing.rows.length > 0) {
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

    const now = new Date().toISOString();
    const userId = createdAuth.user.id;

    await this.databaseService.query(
      `INSERT INTO public.users (
         id, name, email, phone, role, donor_type, status, language,
         terms_accepted_at, privacy_accepted_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, 'pending_verification', 'en', $7, $7)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         role = EXCLUDED.role,
         donor_type = EXCLUDED.donor_type,
         terms_accepted_at = EXCLUDED.terms_accepted_at,
         privacy_accepted_at = EXCLUDED.privacy_accepted_at`,
      [
        userId,
        input.name,
        input.email ?? null,
        input.phone ?? null,
        input.role,
        input.donorType ?? null,
        now,
      ],
    );

    await this.databaseService.query(
      `INSERT INTO public.user_private_details (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );

    // Trigger initial verification OTP (FR-02)
    const otpSent = await this.dispatchVerificationOtp(input.email ?? input.phone!);

    return {
      id: userId,
      name: input.name,
      email: input.email ?? null,
      phone: input.phone ?? null,
      role: input.role,
      donorType: input.donorType ?? null,
      status: 'pending_verification' as const,
      termsAcceptedAt: now,
      privacyAcceptedAt: now,
      otpSent,
    };
  }

  async verifyOtp(input: VerifyOtpInput) {
    if (this.devOtpCode && input.code === this.devOtpCode) {
      return this.verifyDevOtp(input);
    }

    const isEmail = input.identifier.includes('@');
    const verifyResult = isEmail
      ? await this.databaseService.createUserAuthClient().verifyOtp({
          email: input.identifier,
          token: input.code,
          type: 'signup',
        })
      : await this.databaseService.createUserAuthClient().verifyOtp({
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

    const updated = await this.databaseService.query<UserRow>(
      `UPDATE public.users
       SET status = 'active',
           updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [userId],
    );

    await this.databaseService.supabaseAdmin.auth.admin.updateUserById(userId, {
      email_confirm: isEmail ? true : undefined,
      phone_confirm: !isEmail ? true : undefined,
      user_metadata: {
        ...verifyResult.data.user.user_metadata,
        status: 'active',
      },
    });

    const userRow = updated.rows[0];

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

  /**
   * Development-only verification with the fixed `AUTH_DEV_OTP_CODE`, while no email provider
   * delivers real OTPs. It only activates accounts still awaiting verification and does not
   * sign the user in, so the code can never be used to get into an account without its
   * password; the user signs in next.
   */
  private async verifyDevOtp(input: VerifyOtpInput) {
    const isEmail = input.identifier.includes('@');
    const pendingRes = await this.databaseService.query<UserRow>(
      `SELECT * FROM public.users
       WHERE ${isEmail ? 'email' : 'phone'} = $1 AND status = 'pending_verification'
       LIMIT 1`,
      [input.identifier],
    );
    const pending = pendingRes.rows[0];
    if (!pending) {
      // Same response as a wrong code, so the endpoint does not reveal which accounts exist
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: 'Invalid or expired OTP code',
      });
    }

    // Confirm in Supabase Auth first: password sign-in is refused until the email/phone is
    // confirmed, so an account must not become active here while that step can still fail
    const { error } = await this.databaseService.supabaseAdmin.auth.admin.updateUserById(
      pending.id,
      isEmail ? { email_confirm: true } : { phone_confirm: true },
    );
    if (error) {
      throw new BadRequestException({
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        message: `Failed to verify account: ${error.message}`,
      });
    }

    const updated = await this.databaseService.query<UserRow>(
      `UPDATE public.users
       SET status = 'active',
           updated_at = NOW()
       WHERE id = $1 AND status = 'pending_verification'
       RETURNING *`,
      [pending.id],
    );
    const user = updated.rows[0] ?? pending;
    this.logger.warn(`Account ${user.id} verified with the development OTP (AUTH_DEV_OTP_CODE)`);

    return {
      verified: true,
      accessToken: null,
      refreshToken: null,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        status: 'active' as const,
        language: user.language,
      },
    };
  }

  async resendOtp(input: ResendOtpInput) {
    const otpSent = await this.dispatchVerificationOtp(input.identifier);
    return {
      identifier: input.identifier,
      otpSent,
    };
  }

  async login(input: LoginInput) {
    const userRes = await this.databaseService.query<UserRow>(
      `SELECT * FROM public.users
       WHERE email = $1 OR phone = $1
       LIMIT 1`,
      [input.identifier],
    );

    const user = userRes.rows[0];
    if (!user) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid credentials',
      });
    }

    // Check brute-force lockout (FR-06: 15 minutes after 5 failed attempts)
    if (user.locked_until) {
      const lockedUntilDate = new Date(user.locked_until);
      const now = new Date();
      if (lockedUntilDate > now) {
        const remainingMinutes = Math.max(
          1,
          Math.ceil((lockedUntilDate.getTime() - now.getTime()) / 60000),
        );
        throw new HttpException(
          {
            errorCode: ERROR_CODES.ACCOUNT_LOCKED,
            message: `Account is locked due to multiple failed login attempts. Try again in ${remainingMinutes} minute(s).`,
            details: { lockedUntil: lockedUntilDate.toISOString(), remainingMinutes },
          },
          HttpStatus.LOCKED,
        );
      }
    }

    if (user.status === 'pending_verification') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Please verify your account with the one-time password (OTP) before signing in.',
      });
    }

    if (user.status === 'deactivated' || user.status === 'suspended' || user.status === 'banned') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.ACCOUNT_RESTRICTED,
        message: `Your account is ${user.status}. Contact support if you think this is a mistake.`,
      });
    }

    const isEmail = input.identifier.includes('@');
    const signInResult = await this.databaseService.createUserAuthClient().signInWithPassword(
      isEmail
        ? { email: input.identifier, password: input.password }
        : { phone: input.identifier, password: input.password },
    );

    if (signInResult.error || !signInResult.data?.session) {
      const nextAttempts = (user.failed_login_attempts ?? 0) + 1;

      if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
        const lockedUntil = new Date(Date.now() + ACCOUNT_LOCKOUT_MINUTES * 60 * 1000);
        await this.databaseService.query(
          `UPDATE public.users
           SET failed_login_attempts = $2,
               locked_until = $3,
               updated_at = NOW()
           WHERE id = $1`,
          [user.id, nextAttempts, lockedUntil.toISOString()],
        );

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

      await this.databaseService.query(
        `UPDATE public.users
         SET failed_login_attempts = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [user.id, nextAttempts],
      );

      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid credentials',
      });
    }

    // Reset failed attempts on successful login
    if (user.failed_login_attempts > 0 || user.locked_until) {
      await this.databaseService.query(
        `UPDATE public.users
         SET failed_login_attempts = 0,
             locked_until = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [user.id],
      );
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
      await this.databaseService.createUserAuthClient().resetPasswordForEmail(input.identifier);
    } else {
      await this.databaseService.createUserAuthClient().signInWithOtp({ phone: input.identifier });
    }
    return {
      identifier: input.identifier,
      resetSent: true,
    };
  }

  async confirmPasswordReset(input: PasswordResetConfirmInput) {
    const verifyRes = await this.databaseService.createUserAuthClient().verifyOtp(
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

    await this.databaseService.query(
      `UPDATE public.users
       SET failed_login_attempts = 0,
           locked_until = NULL,
           updated_at = NOW()
       WHERE id = $1`,
      [userId],
    );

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
    const upsertRes = await this.databaseService.query<UserRow>(
      `INSERT INTO public.users (
         id, name, email, role, donor_type, status, language,
         terms_accepted_at, privacy_accepted_at
       )
       VALUES ($1, $2, $3, $4, $5, 'active', 'en', NOW(), NOW())
       ON CONFLICT (id) DO UPDATE SET
         role = CASE WHEN users.status = 'pending_verification' THEN EXCLUDED.role ELSE users.role END,
         donor_type = CASE
           WHEN users.status = 'pending_verification' THEN EXCLUDED.donor_type
           ELSE users.donor_type
         END,
         status = CASE
           WHEN users.status = 'pending_verification' THEN 'active'::public.user_status
           ELSE users.status
         END,
         updated_at = NOW()
       RETURNING *`,
      [authUser.id, name, authUser.email ?? null, input.role, input.donorType ?? null],
    );

    const userRow = upsertRes.rows[0]!;
    if (userRow.status !== 'active') {
      throw new ForbiddenException({
        errorCode:
          userRow.status === 'pending_verification'
            ? ERROR_CODES.FORBIDDEN
            : ERROR_CODES.ACCOUNT_RESTRICTED,
        message: `Your account is ${userRow.status}. Contact support if you think this is a mistake.`,
      });
    }

    await this.databaseService.query(
      `INSERT INTO public.user_private_details (user_id)
       VALUES ($1)
       ON CONFLICT (user_id) DO NOTHING`,
      [authUser.id],
    );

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

  /** Returns false when Supabase could not send the code, such as on an SMTP failure. */
  private async dispatchVerificationOtp(identifier: string): Promise<boolean> {
    if (this.devOtpCode) {
      this.logger.log('Verification OTP not sent: AUTH_DEV_OTP_CODE is set');
      return true;
    }
    const { error } = await this.databaseService.createUserAuthClient().signInWithOtp(
      identifier.includes('@') ? { email: identifier } : { phone: identifier },
    );
    if (error) {
      this.logger.error(`Verification OTP not sent: ${error.message}`);
      return false;
    }
    return true;
  }
}

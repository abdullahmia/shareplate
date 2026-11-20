import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  type AuthenticatedUser,
  ERROR_CODES,
  type SupportedLocale,
  type UserRole,
  type UserStatus,
} from '@shareplate/common';
import { DatabaseService } from '../../database/database.service';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly databaseService: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthenticatedUser;
    }>();

    const authHeader = request.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Missing or malformed Authorization Bearer token',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Empty Bearer token',
      });
    }

    const { data, error } = await this.databaseService.supabaseAdmin.auth.getUser(token);
    // A suspended or banned user is also banned in Supabase Auth (FR-46), which rejects their
    // still-valid token; answer like any restricted account so clients sign them out
    if (error?.code === 'user_banned') {
      throw await this.restrictedAccount(token);
    }
    if (error || !data?.user) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid or expired access token',
      });
    }

    // Role and status come from public.users, never from user_metadata: users can rewrite
    // their own user_metadata via supabase.auth.updateUser() with just their access token.
    const userRes = await this.databaseService.query<{
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      role: UserRole;
      status: UserStatus;
      language: SupportedLocale;
    }>(
      `SELECT id, name, email, phone, role, status, language
       FROM public.users
       WHERE id = $1`,
      [data.user.id],
    );

    const account = userRes.rows[0];
    if (!account) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'No Shareplat account exists for this access token',
      });
    }

    const { role, status } = account;

    if (status === 'pending_verification') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: 'Account must verify OTP before accessing this resource (FR-02)',
      });
    }

    // Checked on every request, so a suspension or ban takes effect immediately (FR-46)
    if (status === 'suspended' || status === 'banned' || status === 'deactivated') {
      throw restrictedAccountError(status);
    }

    request.user = {
      id: account.id,
      email: account.email,
      phone: account.phone,
      name: account.name,
      role,
      status,
      language: account.language,
      // Resolved from the database by VerifiedRecipientGuard where a route needs them
      organizationId: null,
      organizationVerificationStatus: null,
    };

    return true;
  }

  /** The restriction for a token Supabase Auth refused as banned, with the user's status. */
  private async restrictedAccount(token: string): Promise<ForbiddenException> {
    try {
      const { data } = await this.databaseService.supabaseAdmin.auth.getClaims(token);
      const userId = data?.claims?.sub;
      if (userId) {
        const result = await this.databaseService.query<{ status: UserStatus }>(
          `SELECT status FROM public.users WHERE id = $1`,
          [userId],
        );
        const status = result.rows[0]?.status;
        if (status === 'suspended' || status === 'banned' || status === 'deactivated') {
          return restrictedAccountError(status);
        }
      }
    } catch {
      // Fall through to the generic restriction
    }
    return restrictedAccountError(null);
  }
}

function restrictedAccountError(status: UserStatus | null) {
  return new ForbiddenException({
    errorCode: ERROR_CODES.ACCOUNT_RESTRICTED,
    message: `Your account is ${status ?? 'restricted'}. Contact support if you think this is a mistake.`,
    details: status ? { status: [status] } : undefined,
  });
}

import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type AuthenticatedUser, ERROR_CODES } from '@shareplate/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { users } from '../../database/schema';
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
    if (error || !data?.user) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid or expired access token',
      });
    }

    // Role and status come from public.users, never from user_metadata: users can rewrite
    // their own user_metadata via supabase.auth.updateUser() with just their access token.
    const [account] = await this.databaseService.db
      .select({
        id: users.id,
        name: users.name,
        email: users.email,
        phone: users.phone,
        role: users.role,
        status: users.status,
        language: users.language,
      })
      .from(users)
      .where(eq(users.id, data.user.id))
      .limit(1);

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

    if (status === 'suspended' || status === 'banned' || status === 'deactivated') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.FORBIDDEN,
        message: `Account is currently ${status}`,
      });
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
}

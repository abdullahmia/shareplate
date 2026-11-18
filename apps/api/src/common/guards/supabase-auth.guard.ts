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
    if (error || !data?.user) {
      throw new UnauthorizedException({
        errorCode: ERROR_CODES.UNAUTHORIZED,
        message: 'Invalid or expired access token',
      });
    }

    const authUser = data.user;
    const role = ((authUser.user_metadata?.role as UserRole) ?? 'donor') as UserRole;
    const status = ((authUser.user_metadata?.status as UserStatus) ?? 'active') as UserStatus;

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
      id: authUser.id,
      email: authUser.email ?? null,
      phone: authUser.phone ?? null,
      name: (authUser.user_metadata?.name as string) ?? 'Shareplat User',
      role,
      status,
      language: (authUser.user_metadata?.language as 'en' | 'bn') ?? 'en',
      organizationId: (authUser.user_metadata?.organizationId as string) ?? null,
      organizationVerificationStatus:
        (authUser.user_metadata?.organizationVerificationStatus as 'pending' | 'approved') ?? null,
    };

    return true;
  }
}

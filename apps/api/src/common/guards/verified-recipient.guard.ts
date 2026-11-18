import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { type AuthenticatedUser, ERROR_CODES } from '@shareplate/common';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../../database/database.service';
import { organizationMembers, organizations } from '../../database/schema';

/**
 * Blocks Recipients whose organization is not `approved` from claiming food (FR-11).
 * The status is read from the database, never from token metadata the user could edit.
 * On success, attaches the verified `organizationId` to `req.user` for downstream use.
 */
@Injectable()
export class VerifiedRecipientGuard implements CanActivate {
  constructor(private readonly databaseService: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    const user = request.user;

    const [organization] = user
      ? await this.databaseService.db
          .select({
            organizationId: organizations.id,
            verificationStatus: organizations.verificationStatus,
          })
          .from(organizationMembers)
          .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
          .where(
            and(eq(organizationMembers.userId, user.id), eq(organizations.orgRole, 'recipient')),
          )
          .limit(1)
      : [];

    if (!user || user.role !== 'recipient' || organization?.verificationStatus !== 'approved') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED,
        message: 'Only verified Recipient organizations may claim food (FR-11)',
        details: { verificationStatus: organization?.verificationStatus ?? null },
      });
    }

    request.user = {
      ...user,
      organizationId: organization.organizationId,
      organizationVerificationStatus: organization.verificationStatus,
    };
    return true;
  }
}

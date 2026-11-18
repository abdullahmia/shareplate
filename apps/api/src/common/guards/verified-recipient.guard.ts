import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { type AuthenticatedUser, ERROR_CODES, type VerificationStatus } from '@shareplate/common';
import { DatabaseService } from '../../database/database.service';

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

    const result = user
      ? await this.databaseService.query<{
          organization_id: string;
          verification_status: VerificationStatus;
        }>(
          `SELECT o.id AS organization_id, o.verification_status
           FROM public.organization_members m
           JOIN public.organizations o ON o.id = m.organization_id
           WHERE m.user_id = $1 AND o.org_role = 'recipient'
           LIMIT 1`,
          [user.id],
        )
      : { rows: [] };

    const organization = result.rows[0];
    if (!user || user.role !== 'recipient' || organization?.verification_status !== 'approved') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED,
        message: 'Only verified Recipient organizations may claim food (FR-11)',
        details: { verificationStatus: organization?.verification_status ?? null },
      });
    }

    request.user = {
      ...user,
      organizationId: organization.organization_id,
      organizationVerificationStatus: organization.verification_status,
    };
    return true;
  }
}

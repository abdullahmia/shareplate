import { ForbiddenException, Injectable } from '@nestjs/common';
import { type AuthenticatedUser, ERROR_CODES } from '@shareplate/common';
import type { CreateClaimInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class ClaimsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createClaim(user: AuthenticatedUser, input: CreateClaimInput) {
    if (user.organizationVerificationStatus !== 'approved') {
      throw new ForbiddenException({
        errorCode: ERROR_CODES.RECIPIENT_NOT_VERIFIED,
        message: 'Only verified Recipient organizations may claim food (FR-11)',
      });
    }

    return {
      recipientId: user.id,
      ...input,
      status: 'claimed',
      createdAt: new Date().toISOString(),
    };
  }
}

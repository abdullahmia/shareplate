import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import type { CreateClaimInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class ClaimsService {
  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Callers must pass `VerifiedRecipientGuard` (FR-11), which sets `user.organizationId`.
   */
  async createClaim(user: AuthenticatedUser, input: CreateClaimInput) {
    return {
      recipientId: user.id,
      organizationId: user.organizationId,
      ...input,
      status: 'claimed',
      createdAt: new Date().toISOString(),
    };
  }
}

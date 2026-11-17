import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import type { CreateOrganizationInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class OrganizationsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createOrganization(user: AuthenticatedUser, input: CreateOrganizationInput) {
    return {
      ownerUserId: user.id,
      ...input,
      verificationStatus: 'pending',
      verifiedBadge: false,
      createdAt: new Date().toISOString(),
    };
  }
}

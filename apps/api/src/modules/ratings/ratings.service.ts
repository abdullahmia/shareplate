import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import type { CreateRatingInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class RatingsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createRating(user: AuthenticatedUser, claimId: string, input: CreateRatingInput) {
    return {
      claimId,
      raterId: user.id,
      ...input,
      createdAt: new Date().toISOString(),
    };
  }
}

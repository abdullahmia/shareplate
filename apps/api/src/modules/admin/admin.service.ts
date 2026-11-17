import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class AdminService {
  constructor(private readonly databaseService: DatabaseService) {}

  async getAnalytics(admin: AuthenticatedUser) {
    return {
      requestedBy: admin.id,
      totalListings: 0,
      totalClaims: 0,
      completedHandovers: 0,
      completionRatePct: 0,
      avgTimeToClaimMinutes: 0,
      activeUsers: 0,
    };
  }
}

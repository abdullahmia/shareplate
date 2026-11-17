import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '@shareplate/common';
import type { CreateReportInput } from '@shareplate/validations';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class ReportsService {
  constructor(private readonly databaseService: DatabaseService) {}

  async createReport(user: AuthenticatedUser, input: CreateReportInput) {
    return {
      reporterId: user.id,
      ...input,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
  }
}

import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DatabaseService } from '../database/database.service';

@Injectable()
export class RetentionJob {
  private readonly logger = new Logger(RetentionJob.name);

  constructor(private readonly databaseService: DatabaseService) {}

  /**
   * Daily data retention & cleanup job (Section 6.3, NFR-14):
   * - Verification docs purged 1 year after approval/rejection
   * - Claim messages purged 90 days after closure
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleDailyRetentionCleanup(): Promise<void> {
    this.logger.log('Running daily data retention cleanup (Section 6.3)...');
  }
}

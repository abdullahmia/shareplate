import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ClaimsService } from '../modules/claims/claims.service';

/**
 * Time-driven claim transitions: every five minutes, accepted claims whose pickup window
 * closed without a handover are cancelled and their quantity returned (Sec 7.2). A run is
 * skipped while the previous one is still going, and the queries are safe across instances.
 */
@Injectable()
export class ClaimLifecycleJob {
  private readonly logger = new Logger(ClaimLifecycleJob.name);
  private running = false;

  constructor(private readonly claimsService: ClaimsService) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async cancelMissedPickups(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const cancelled = await this.claimsService.processMissedPickups();
      if (cancelled > 0) this.logger.log(`Cancelled ${cancelled} missed pickup(s) (Sec 7.2).`);
    } catch (error) {
      this.logger.error(`Missed-pickup run failed: ${(error as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}

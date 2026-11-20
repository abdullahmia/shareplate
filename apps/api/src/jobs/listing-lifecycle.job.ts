import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ListingsService } from '../modules/listings/listings.service';
import { RecurringListingsService } from '../modules/listings/recurring-listings.service';

/**
 * Time-driven listing transitions: auto-expiry every minute (FR-19) and publishing of due
 * recurring listings every five minutes (FR-21). Each run is skipped while the previous one
 * is still in progress, and the queries themselves are safe across API instances.
 */
@Injectable()
export class ListingLifecycleJob {
  private readonly logger = new Logger(ListingLifecycleJob.name);
  private expiryRunning = false;
  private recurringRunning = false;

  constructor(
    private readonly listingsService: ListingsService,
    private readonly recurringListingsService: RecurringListingsService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async expireListings(): Promise<void> {
    if (this.expiryRunning) return;
    this.expiryRunning = true;
    try {
      const expired = await this.listingsService.processExpiredListings();
      if (expired > 0) this.logger.log(`Marked ${expired} listing(s) expired (FR-19).`);
    } catch (error) {
      this.logger.error(`Listing expiry run failed: ${(error as Error).message}`);
    } finally {
      this.expiryRunning = false;
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async publishRecurringListings(): Promise<void> {
    if (this.recurringRunning) return;
    this.recurringRunning = true;
    try {
      const published = await this.recurringListingsService.generateDueListings();
      if (published > 0) this.logger.log(`Published ${published} recurring listing(s) (FR-21).`);
    } catch (error) {
      this.logger.error(`Recurring listing run failed: ${(error as Error).message}`);
    } finally {
      this.recurringRunning = false;
    }
  }
}

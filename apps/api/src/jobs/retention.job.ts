import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { MessagesService } from '../modules/messages/messages.service';
import { OrganizationsService } from '../modules/organizations/organizations.service';
import { UsersService } from '../modules/users/users.service';

@Injectable()
export class RetentionJob {
  private readonly logger = new Logger(RetentionJob.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly organizationsService: OrganizationsService,
    private readonly messagesService: MessagesService,
  ) {}

  /**
   * Daily data retention & cleanup job (Section 6.3, NFR-14):
   * - Anonymize PII for deactivated accounts 30 days after deletion request (NFR-14)
   * - Verification docs purged 1 year after approval/rejection
   * - Claim messages purged 90 days after closure
   */
  @Cron(CronExpression.EVERY_DAY_AT_MIDNIGHT)
  async handleDailyRetentionCleanup(): Promise<void> {
    this.logger.log('Running daily data retention cleanup (Section 6.3, NFR-14)...');
    const anonymizedCount = await this.usersService.processDueAccountAnonymizations();
    if (anonymizedCount > 0) {
      this.logger.log(`Anonymized ${anonymizedCount} due user account(s).`);
    }

    const purgedDocsCount = await this.organizationsService.purgeExpiredVerificationDocuments();
    if (purgedDocsCount > 0) {
      this.logger.log(`Purged ${purgedDocsCount} expired verification document(s).`);
    }

    const purgedMessages = await this.messagesService.purgeExpiredMessages();
    if (purgedMessages > 0) {
      this.logger.log(`Deleted ${purgedMessages} claim message(s) past retention (Sec 6.3).`);
    }
  }
}

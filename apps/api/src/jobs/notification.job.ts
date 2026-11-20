import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression, Interval } from '@nestjs/schedule';
import { NotificationDeliveryService } from '../modules/notifications/notification-delivery.service';
import { NotificationsService } from '../modules/notifications/notifications.service';

/**
 * Notification timers: email/SMS delivery of new notifications every 10 seconds (FR-38,
 * FR-39) and 1-hour pickup reminders every five minutes (FR-40). Each run is skipped while
 * the previous one is still going; the queries are safe across API instances.
 */
@Injectable()
export class NotificationJob {
  private readonly logger = new Logger(NotificationJob.name);
  private delivering = false;
  private reminding = false;

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly deliveryService: NotificationDeliveryService,
  ) {}

  @Interval(10_000)
  async deliverNotifications(): Promise<void> {
    if (this.delivering) return;
    this.delivering = true;
    try {
      await this.deliveryService.deliverPending();
    } catch (error) {
      this.logger.error(`Notification delivery run failed: ${(error as Error).message}`);
    } finally {
      this.delivering = false;
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async sendPickupReminders(): Promise<void> {
    if (this.reminding) return;
    this.reminding = true;
    try {
      const sent = await this.notificationsService.sendPickupReminders();
      if (sent > 0) this.logger.log(`Sent ${sent} pickup reminder(s) (FR-40).`);
    } catch (error) {
      this.logger.error(`Pickup reminder run failed: ${(error as Error).message}`);
    } finally {
      this.reminding = false;
    }
  }
}

import { Module } from '@nestjs/common';
import { loadEnvConfig } from '../../config/env.config';
import {
  EMAIL_CHANNEL,
  LogEmailChannel,
  LogSmsChannel,
  ResendEmailChannel,
  SMS_CHANNEL,
} from './channels/notification-channels';
import { NotificationDeliveryService } from './notification-delivery.service';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

@Module({
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationDeliveryService,
    {
      provide: EMAIL_CHANNEL,
      useFactory: () => {
        const env = loadEnvConfig();
        return env.EMAIL_DRIVER === 'resend'
          ? new ResendEmailChannel(env.RESEND_API_KEY, env.EMAIL_FROM)
          : new LogEmailChannel();
      },
    },
    { provide: SMS_CHANNEL, useFactory: () => new LogSmsChannel() },
  ],
  exports: [NotificationsService, NotificationDeliveryService, EMAIL_CHANNEL],
})
export class NotificationsModule {}

import { Global, Logger, Module } from '@nestjs/common';

import { NotificationDeliverySchedulerService } from '../jobs/notification-delivery-scheduler.service';
import { PrismaModule } from '../persistence/prisma.module';
import { ChannelNotificationDeliveryProvider } from './channel-notification-delivery.provider';
import { EMAIL_SENDER, type EmailSender } from './email/email-sender';
import { LogEmailSender } from './email/log-email-sender';
import { ResendEmailSender } from './email/resend-email-sender';
import { NotificationDeliveryExecutorService } from './notification-delivery-executor.service';
import { NOTIFICATION_DELIVERY_PROVIDER } from './notification-delivery.provider';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { SandboxNotificationDeliveryProvider } from './sandbox-notification-delivery.provider';

function createEmailSender(): EmailSender {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    new Logger('EmailSender').warn({
      event: 'email_provider_disabled',
      reason: 'RESEND_API_KEY ausente',
    });
    return new LogEmailSender();
  }
  const from = process.env.EMAIL_FROM;
  if (!from) {
    throw new Error(
      'EMAIL_FROM é obrigatório quando RESEND_API_KEY está definido',
    );
  }
  return new ResendEmailSender({
    apiKey,
    from,
    baseUrl: process.env.RESEND_API_URL,
  });
}

@Global()
@Module({
  imports: [PrismaModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationDeliveryExecutorService,
    NotificationDeliverySchedulerService,
    SandboxNotificationDeliveryProvider,
    ChannelNotificationDeliveryProvider,
    { provide: EMAIL_SENDER, useFactory: createEmailSender },
    {
      provide: NOTIFICATION_DELIVERY_PROVIDER,
      useExisting: ChannelNotificationDeliveryProvider,
    },
  ],
  exports: [NotificationsService, NotificationDeliveryExecutorService],
})
export class NotificationsModule {}

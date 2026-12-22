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
import { FcmPushSender, type FcmServiceAccount } from './push/fcm-push-sender';
import { LogPushSender } from './push/log-push-sender';
import { PUSH_SENDER, type PushSender } from './push/push-sender';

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

function createPushSender(): PushSender {
  const raw = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (!raw) {
    new Logger('PushSender').warn({
      event: 'push_provider_disabled',
      reason: 'FCM_SERVICE_ACCOUNT_JSON ausente',
    });
    return new LogPushSender();
  }
  const account = JSON.parse(raw) as Partial<FcmServiceAccount>;
  if (!account.project_id || !account.client_email || !account.private_key) {
    throw new Error(
      'FCM_SERVICE_ACCOUNT_JSON precisa de project_id, client_email e private_key',
    );
  }
  return new FcmPushSender({
    serviceAccount: {
      project_id: account.project_id,
      client_email: account.client_email,
      private_key: account.private_key,
    },
    apiUrl: process.env.FCM_API_URL,
    tokenUrl: process.env.FCM_TOKEN_URL,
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
    ChannelNotificationDeliveryProvider,
    { provide: EMAIL_SENDER, useFactory: createEmailSender },
    { provide: PUSH_SENDER, useFactory: createPushSender },
    {
      provide: NOTIFICATION_DELIVERY_PROVIDER,
      useExisting: ChannelNotificationDeliveryProvider,
    },
  ],
  exports: [NotificationsService, NotificationDeliveryExecutorService],
})
export class NotificationsModule {}

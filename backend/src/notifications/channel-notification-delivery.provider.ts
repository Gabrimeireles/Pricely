import { Inject, Injectable } from '@nestjs/common';

import { EMAIL_SENDER, type EmailSender } from './email/email-sender';
import { notificationEmail } from './email/email-templates';
import {
  type NotificationDeliveryProvider,
  type NotificationDeliveryRequest,
  type NotificationDeliveryResult,
} from './notification-delivery.provider';
import { NotificationsService } from './notifications.service';
import { SandboxNotificationDeliveryProvider } from './sandbox-notification-delivery.provider';

// E-mail sai pelo EmailSender; push segue no sandbox até existir provider de push.
@Injectable()
export class ChannelNotificationDeliveryProvider implements NotificationDeliveryProvider {
  constructor(
    private readonly sandbox: SandboxNotificationDeliveryProvider,
    @Inject(EMAIL_SENDER) private readonly emailSender: EmailSender,
    private readonly notificationsService: NotificationsService,
  ) {}

  async deliver(
    request: NotificationDeliveryRequest,
  ): Promise<NotificationDeliveryResult> {
    if (request.channel !== 'email') {
      return this.sandbox.deliver(request);
    }
    if (!request.email) {
      return { failureReason: 'email_recipient_missing', retryable: false };
    }
    const sent = await this.emailSender.send({
      to: request.email.to,
      unsubscribeUrl: request.email.unsubscribeUrl,
      idempotencyKey: `notification-delivery-${request.attemptId}`,
      ...notificationEmail({
        title: request.title,
        message: request.message,
        unsubscribeUrl: request.email.unsubscribeUrl,
        appUrl: this.notificationsService.webAppUrl(),
      }),
    });
    return sent.failureReason
      ? { failureReason: sent.failureReason, retryable: sent.retryable }
      : { providerMessageId: sent.id };
  }
}

import { Inject, Injectable } from '@nestjs/common';

import { EMAIL_SENDER, type EmailSender } from './email/email-sender';
import { notificationEmail } from './email/email-templates';
import {
  type NotificationDeliveryProvider,
  type NotificationDeliveryRequest,
  type NotificationDeliveryResult,
} from './notification-delivery.provider';
import { NotificationsService } from './notifications.service';
import { PUSH_SENDER, type PushSender } from './push/push-sender';

// E-mail sai pelo EmailSender, push pelo PushSender.
@Injectable()
export class ChannelNotificationDeliveryProvider implements NotificationDeliveryProvider {
  constructor(
    @Inject(PUSH_SENDER) private readonly pushSender: PushSender,
    @Inject(EMAIL_SENDER) private readonly emailSender: EmailSender,
    private readonly notificationsService: NotificationsService,
  ) {}

  async deliver(
    request: NotificationDeliveryRequest,
  ): Promise<NotificationDeliveryResult> {
    if (request.channel === 'push') {
      return this.deliverPush(request);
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

  private async deliverPush(
    request: NotificationDeliveryRequest,
  ): Promise<NotificationDeliveryResult> {
    if (!request.push) {
      return { failureReason: 'push_token_missing', retryable: false };
    }
    // O FCM só aceita valores string em data.
    const data: Record<string, string> = {};
    for (const [key, value] of Object.entries(request.metadata ?? {})) {
      if (typeof value === 'string') {
        data[key] = value;
      }
    }
    const sent = await this.pushSender.send({
      token: request.push.token,
      title: request.title,
      body: request.message,
      data,
    });
    if (sent.invalidToken) {
      await this.notificationsService.deactivatePushDevice(
        request.destination.id,
      );
    }
    return sent.failureReason
      ? { failureReason: sent.failureReason, retryable: sent.retryable }
      : { providerMessageId: sent.id };
  }
}

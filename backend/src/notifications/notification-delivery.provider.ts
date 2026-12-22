import { type UserNotificationDeliveryChannel } from '@prisma/client';

export interface NotificationDeliveryRequest {
  attemptId: string;
  channel: UserNotificationDeliveryChannel;
  title: string;
  message: string;
  destination: {
    id: string;
    label: string;
    provider?: string;
  };
  metadata?: Record<string, unknown>;
  // Só no canal email: o endereço real e o link de descadastro (label é mascarado para log).
  email?: {
    to: string;
    unsubscribeUrl: string;
  };
  // Só no canal push: o token decifrado do aparelho.
  push?: {
    token: string;
  };
}

export interface NotificationDeliveryResult {
  providerMessageId?: string;
  retryable?: boolean;
  failureReason?: string;
}

export interface NotificationDeliveryProvider {
  deliver(
    request: NotificationDeliveryRequest,
  ): Promise<NotificationDeliveryResult>;
}

export const NOTIFICATION_DELIVERY_PROVIDER =
  'NOTIFICATION_DELIVERY_PROVIDER';

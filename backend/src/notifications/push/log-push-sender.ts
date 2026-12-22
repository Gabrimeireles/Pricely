import { Logger } from '@nestjs/common';

import {
  type PushMessage,
  type PushSendResult,
  type PushSender,
} from './push-sender';

// Sem FCM_SERVICE_ACCOUNT_JSON nada sai. Fora de produção conta como enviado; em produção é falha.
export class LogPushSender implements PushSender {
  private readonly logger = new Logger(LogPushSender.name);

  async send(message: PushMessage): Promise<PushSendResult> {
    const production = process.env.NODE_ENV === 'production';
    this.logger.warn({
      event: 'push_not_sent_no_provider',
      tokenTail: message.token.slice(-6),
      title: message.title,
    });
    return production
      ? { failureReason: 'push_provider_not_configured', retryable: false }
      : { id: 'log-only' };
  }
}

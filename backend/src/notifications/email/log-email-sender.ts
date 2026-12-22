import { Logger } from '@nestjs/common';

import {
  type EmailMessage,
  type EmailSendResult,
  type EmailSender,
} from './email-sender';

// Sem RESEND_API_KEY nada sai. Fora de produção o e-mail (com os links) vai para o log e conta como enviado;
// em produção é falha, para o usuário e o painel de entregas não acharem que saiu.
export class LogEmailSender implements EmailSender {
  private readonly logger = new Logger(LogEmailSender.name);

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const production = process.env.NODE_ENV === 'production';
    const [name, domain] = message.to.split('@');
    this.logger.warn({
      event: 'email_not_sent_no_provider',
      to: domain ? `${name.slice(0, 2)}***@${domain}` : '[email]',
      subject: message.subject,
      text: production ? undefined : message.text,
    });
    return production
      ? { failureReason: 'email_provider_not_configured', retryable: false }
      : { id: 'log-only' };
  }
}

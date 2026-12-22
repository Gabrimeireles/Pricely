import { Logger } from '@nestjs/common';

import {
  type EmailMessage,
  type EmailSendResult,
  type EmailSender,
} from './email-sender';

// Sem RESEND_API_KEY: nada sai, o e-mail fica no log. Fora de produção o texto (com os links) vai junto.
export class LogEmailSender implements EmailSender {
  private readonly logger = new Logger(LogEmailSender.name);

  async send(message: EmailMessage): Promise<EmailSendResult> {
    const [name, domain] = message.to.split('@');
    this.logger.log({
      event: 'email_not_sent_no_provider',
      to: domain ? `${name.slice(0, 2)}***@${domain}` : '[email]',
      subject: message.subject,
      text: process.env.NODE_ENV === 'production' ? undefined : message.text,
    });
    return { id: 'log-only' };
  }
}

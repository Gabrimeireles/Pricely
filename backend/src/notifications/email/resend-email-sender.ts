import {
  type EmailMessage,
  type EmailSendResult,
  type EmailSender,
} from './email-sender';

export interface ResendConfig {
  apiKey: string;
  from: string;
  baseUrl?: string;
  timeoutMs?: number;
}

// API HTTP do Resend (POST /emails) pelo fetch do Node: sem SDK.
export class ResendEmailSender implements EmailSender {
  constructor(private readonly config: ResendConfig) {}

  async send(message: EmailMessage): Promise<EmailSendResult> {
    let response: Response;
    try {
      response = await fetch(
        `${this.config.baseUrl ?? 'https://api.resend.com'}/emails`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${this.config.apiKey}`,
            'Content-Type': 'application/json',
            ...(message.idempotencyKey
              ? { 'Idempotency-Key': message.idempotencyKey }
              : {}),
          },
          body: JSON.stringify({
            from: this.config.from,
            to: [message.to],
            subject: message.subject,
            text: message.text,
            html: message.html,
            headers: message.unsubscribeUrl
              ? { 'List-Unsubscribe': `<${message.unsubscribeUrl}>` }
              : undefined,
          }),
          signal: AbortSignal.timeout(this.config.timeoutMs ?? 10_000),
        },
      );
    } catch (error) {
      return {
        failureReason: `resend_unreachable: ${error instanceof Error ? error.message : 'erro de rede'}`,
        retryable: true,
      };
    }

    if (response.ok) {
      const body = (await response.json().catch(() => ({}))) as { id?: string };
      return { id: body.id };
    }
    const detail = (await response.text().catch(() => '')).slice(0, 300);
    // 429 e 5xx passam; 4xx (remetente não verificado, e-mail inválido) não melhora repetindo.
    return {
      failureReason: `resend_http_${response.status}: ${detail}`,
      retryable: response.status === 429 || response.status >= 500,
    };
  }
}

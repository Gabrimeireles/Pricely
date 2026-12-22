export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  unsubscribeUrl?: string;
}

export interface EmailSendResult {
  id?: string;
  failureReason?: string;
  retryable?: boolean;
}

export interface EmailSender {
  send(message: EmailMessage): Promise<EmailSendResult>;
}

export const EMAIL_SENDER = 'EMAIL_SENDER';

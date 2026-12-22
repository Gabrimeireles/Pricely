export interface PushMessage {
  // Firebase Installation ID registrado pelo app.
  token: string;
  title: string;
  body: string;
  data?: Record<string, string>;
}

export interface PushSendResult {
  id?: string;
  failureReason?: string;
  retryable?: boolean;
  // O FCM disse que o token não vale mais: o aparelho é desativado.
  invalidToken?: boolean;
}

export interface PushSender {
  send(message: PushMessage): Promise<PushSendResult>;
}

export const PUSH_SENDER = 'PUSH_SENDER';

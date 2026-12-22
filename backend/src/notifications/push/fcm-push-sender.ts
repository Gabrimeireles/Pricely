import { createSign } from 'node:crypto';

import {
  type PushMessage,
  type PushSendResult,
  type PushSender,
} from './push-sender';

export interface FcmServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

export interface FcmConfig {
  serviceAccount: FcmServiceAccount;
  apiUrl?: string;
  tokenUrl?: string;
  timeoutMs?: number;
}

const SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

// FCM HTTP v1 com OAuth da conta de serviço (JWT RS256 assinado aqui): sem SDK.
export class FcmPushSender implements PushSender {
  private accessToken?: { value: string; expiresAt: number };

  constructor(private readonly config: FcmConfig) {}

  async send(message: PushMessage): Promise<PushSendResult> {
    let token: string;
    try {
      token = await this.getAccessToken();
    } catch (error) {
      return {
        failureReason: `fcm_auth_failed: ${this.describe(error)}`,
        retryable: true,
      };
    }

    let response: Response;
    try {
      response = await fetch(
        `${this.config.apiUrl ?? 'https://fcm.googleapis.com'}/v1/projects/${this.config.serviceAccount.project_id}/messages:send`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            // O app registra o Firebase Installation ID (FID); `token` é o campo antigo.
            message: {
              fid: message.token,
              notification: { title: message.title, body: message.body },
              data: message.data,
            },
          }),
          signal: AbortSignal.timeout(this.config.timeoutMs ?? 10_000),
        },
      );
    } catch (error) {
      return {
        failureReason: `fcm_unreachable: ${this.describe(error)}`,
        retryable: true,
      };
    }

    if (response.ok) {
      const body = (await response.json().catch(() => ({}))) as {
        name?: string;
      };
      return { id: body.name };
    }

    const text = (await response.text().catch(() => '')).slice(0, 300);
    if (response.status === 401) {
      this.accessToken = undefined;
    }
    // Só o código UNREGISTERED diz que o aparelho sumiu; um 404 sem ele (projeto errado, API
    // desligada) é configuração, e desativar ali apagaria todos os aparelhos.
    const invalidToken = /UNREGISTERED|registration-token-not-registered/.test(
      text,
    );
    return {
      failureReason: `fcm_http_${response.status}: ${text}`,
      retryable:
        !invalidToken &&
        (response.status === 401 ||
          response.status === 429 ||
          response.status >= 500),
      invalidToken,
    };
  }

  private async getAccessToken() {
    if (this.accessToken && this.accessToken.expiresAt > Date.now() + 60_000) {
      return this.accessToken.value;
    }
    const tokenUrl =
      this.config.tokenUrl ?? 'https://oauth2.googleapis.com/token';
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: object) =>
      Buffer.from(JSON.stringify(value)).toString('base64url');
    const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({
      iss: this.config.serviceAccount.client_email,
      scope: SCOPE,
      aud: tokenUrl,
      iat: now,
      exp: now + 3600,
    })}`;
    const signature = createSign('RSA-SHA256')
      .update(unsigned)
      .sign(this.config.serviceAccount.private_key, 'base64url');

    const response = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion: `${unsigned}.${signature}`,
      }),
      signal: AbortSignal.timeout(this.config.timeoutMs ?? 10_000),
    });
    if (!response.ok) {
      throw new Error(`oauth_http_${response.status}`);
    }
    const body = (await response.json()) as {
      access_token: string;
      expires_in: number;
    };
    this.accessToken = {
      value: body.access_token,
      expiresAt: Date.now() + body.expires_in * 1000,
    };
    return body.access_token;
  }

  private describe(error: unknown) {
    return error instanceof Error ? error.message : 'erro desconhecido';
  }
}

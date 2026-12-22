import { generateKeyPairSync, createVerify } from 'node:crypto';

import { ChannelNotificationDeliveryProvider } from '../../../src/notifications/channel-notification-delivery.provider';
import { NotificationDeliveryExecutorService } from '../../../src/notifications/notification-delivery-executor.service';
import { FcmPushSender } from '../../../src/notifications/push/fcm-push-sender';
import { LogPushSender } from '../../../src/notifications/push/log-push-sender';
import {
  decryptPushToken,
  encryptPushToken,
} from '../../../src/notifications/push/push-token-cipher';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
});
const serviceAccount = {
  project_id: 'pricely-test',
  client_email: 'fcm@pricely-test.iam.gserviceaccount.com',
  private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(),
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

describe('push', () => {
  beforeAll(() => {
    process.env.PUSH_TOKEN_SECRET = 'test-push-token-secret';
  });
  afterEach(() => jest.restoreAllMocks());

  describe('push token cipher', () => {
    it('round-trips and never stores the token in clear', () => {
      const ciphertext = encryptPushToken('fcm-token-abcdef123456');

      expect(ciphertext).not.toContain('fcm-token');
      expect(decryptPushToken(ciphertext)).toBe('fcm-token-abcdef123456');
    });

    it('refuses a ciphertext made with another secret', () => {
      const ciphertext = encryptPushToken('fcm-token-abcdef123456');
      process.env.PUSH_TOKEN_SECRET = 'outro-segredo';
      try {
        expect(() => decryptPushToken(ciphertext)).toThrow();
      } finally {
        process.env.PUSH_TOKEN_SECRET = 'test-push-token-secret';
      }
    });
  });

  describe('FcmPushSender', () => {
    const message = {
      token: 'fcm-token',
      title: 'Preço menor',
      body: 'Arroz caiu.',
      data: { resourceId: 'p1' },
    };

    it('signs a service-account JWT, caches the access token and sends to FCM v1', async () => {
      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(
          json({ access_token: 'ya29.token', expires_in: 3600 }),
        )
        .mockResolvedValue(json({ name: 'projects/pricely-test/messages/1' }));
      const sender = new FcmPushSender({ serviceAccount });

      await expect(sender.send(message)).resolves.toEqual({
        id: 'projects/pricely-test/messages/1',
      });
      await sender.send(message);

      expect(fetchMock).toHaveBeenCalledTimes(3);
      const [tokenUrl, tokenInit] = fetchMock.mock.calls[0] as [
        string,
        RequestInit,
      ];
      expect(tokenUrl).toBe('https://oauth2.googleapis.com/token');
      const assertion = new URLSearchParams(
        tokenInit.body as URLSearchParams,
      ).get('assertion')!;
      const [header, claims, signature] = assertion.split('.');
      expect(
        createVerify('RSA-SHA256')
          .update(`${header}.${claims}`)
          .verify(publicKey, signature, 'base64url'),
      ).toBe(true);
      expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual(
        expect.objectContaining({
          iss: serviceAccount.client_email,
          scope: 'https://www.googleapis.com/auth/firebase.messaging',
        }),
      );

      const [sendUrl, sendInit] = fetchMock.mock.calls[1] as [
        string,
        RequestInit,
      ];
      expect(sendUrl).toBe(
        'https://fcm.googleapis.com/v1/projects/pricely-test/messages:send',
      );
      expect((sendInit.headers as Record<string, string>).Authorization).toBe(
        'Bearer ya29.token',
      );
      expect(JSON.parse(sendInit.body as string)).toEqual({
        message: {
          fid: 'fcm-token',
          notification: { title: 'Preço menor', body: 'Arroz caiu.' },
          data: { resourceId: 'p1' },
        },
      });
    });

    it('marks an unregistered token as invalid and not retryable', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(json({ access_token: 't', expires_in: 3600 }))
        .mockResolvedValue(
          json(
            {
              error: {
                status: 'NOT_FOUND',
                details: [{ errorCode: 'UNREGISTERED' }],
              },
            },
            404,
          ),
        );

      await expect(
        new FcmPushSender({ serviceAccount }).send(message),
      ).resolves.toEqual(
        expect.objectContaining({ invalidToken: true, retryable: false }),
      );
    });

    it('does not deactivate on a 404 without UNREGISTERED (wrong project, API off)', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(json({ access_token: 't', expires_in: 3600 }))
        .mockResolvedValue(
          json(
            {
              error: {
                status: 'NOT_FOUND',
                message: 'Requested entity was not found.',
              },
            },
            404,
          ),
        );

      await expect(
        new FcmPushSender({ serviceAccount }).send(message),
      ).resolves.toEqual(
        expect.objectContaining({ invalidToken: false, retryable: false }),
      );
    });

    it.each([429, 503])('retries HTTP %i', async (status) => {
      jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(json({ access_token: 't', expires_in: 3600 }))
        .mockResolvedValue(json({ error: {} }, status));

      await expect(
        new FcmPushSender({ serviceAccount }).send(message),
      ).resolves.toEqual(
        expect.objectContaining({ retryable: true, invalidToken: false }),
      );
    });

    it('drops the cached access token after a 401 so the retry re-authenticates', async () => {
      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValueOnce(json({ access_token: 'old', expires_in: 3600 }))
        .mockResolvedValueOnce(json({ error: {} }, 401))
        .mockResolvedValueOnce(json({ access_token: 'new', expires_in: 3600 }))
        .mockResolvedValueOnce(json({ name: 'm' }));
      const sender = new FcmPushSender({ serviceAccount });

      await expect(sender.send(message)).resolves.toEqual(
        expect.objectContaining({ retryable: true }),
      );
      await expect(sender.send(message)).resolves.toEqual({ id: 'm' });
      expect(
        (
          (fetchMock.mock.calls[3][1] as RequestInit).headers as Record<
            string,
            string
          >
        ).Authorization,
      ).toBe('Bearer new');
    });

    it('treats an OAuth failure as retryable', async () => {
      jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(json({ error: 'invalid_grant' }, 400));

      await expect(
        new FcmPushSender({ serviceAccount }).send(message),
      ).resolves.toEqual({
        failureReason: expect.stringContaining('oauth_http_400'),
        retryable: true,
      });
    });
  });

  describe('LogPushSender', () => {
    const previous = process.env.NODE_ENV;
    afterEach(() => {
      process.env.NODE_ENV = previous;
    });

    it('is a terminal failure in production', async () => {
      process.env.NODE_ENV = 'production';
      await expect(
        new LogPushSender().send({ token: 'fcm-token', title: 't', body: 'b' }),
      ).resolves.toEqual({
        failureReason: 'push_provider_not_configured',
        retryable: false,
      });
    });
  });

  describe('ChannelNotificationDeliveryProvider (push)', () => {
    const request = {
      attemptId: 'attempt-1',
      channel: 'push' as const,
      title: 'Preço menor',
      message: 'Arroz caiu.',
      destination: { id: 'device-1', label: 'android:redacted:123456' },
      metadata: {
        notificationId: 'n1',
        resourceType: 'product',
        resourceId: 'p1',
        ignored: undefined,
      },
      push: { token: 'fcm-token' },
    };

    it('sends string metadata as FCM data', async () => {
      const pushSender = { send: jest.fn().mockResolvedValue({ id: 'm1' }) };
      const p = new ChannelNotificationDeliveryProvider(
        pushSender,
        { send: jest.fn() },
        {} as never,
      );

      await expect(p.deliver(request)).resolves.toEqual({
        providerMessageId: 'm1',
      });
      expect(pushSender.send).toHaveBeenCalledWith({
        token: 'fcm-token',
        title: 'Preço menor',
        body: 'Arroz caiu.',
        data: {
          notificationId: 'n1',
          resourceType: 'product',
          resourceId: 'p1',
        },
      });
    });

    it('deactivates the device when FCM says the token is gone', async () => {
      const notifications = {
        deactivatePushDevice: jest.fn().mockResolvedValue({}),
      };
      const pushSender = {
        send: jest.fn().mockResolvedValue({
          failureReason: 'fcm_http_404',
          retryable: false,
          invalidToken: true,
        }),
      };
      const p = new ChannelNotificationDeliveryProvider(
        pushSender,
        { send: jest.fn() },
        notifications as never,
      );

      await expect(p.deliver(request)).resolves.toEqual({
        failureReason: 'fcm_http_404',
        retryable: false,
      });
      expect(notifications.deactivatePushDevice).toHaveBeenCalledWith(
        'device-1',
      );
    });
  });

  describe('executor (push)', () => {
    function attemptWith(ciphertext: string | null) {
      return {
        id: 'attempt-1',
        userId: 'user-1',
        notificationId: 'n1',
        channel: 'push',
        status: 'queued',
        attemptCount: 0,
        notification: {
          title: 'Preço menor',
          message: 'Arroz caiu.',
          type: 'price_drop',
          resourceType: 'product',
          resourceId: 'p1',
        },
        emailDestination: null,
        pushDevice: {
          id: 'device-1',
          platform: 'android',
          provider: 'fcm',
          deviceTokenTail: '123456789012',
          deviceTokenCiphertext: ciphertext,
          isActive: true,
        },
      };
    }

    function executor(
      deliver = jest.fn().mockResolvedValue({ providerMessageId: 'm1' }),
    ) {
      const notifications = {
        deliveryAllowed: jest.fn().mockResolvedValue(true),
        markDeliverySending: jest.fn().mockResolvedValue({ attemptCount: 1 }),
        markDeliveryDelivered: jest.fn().mockResolvedValue({}),
        markDeliveryFailed: jest.fn().mockResolvedValue({}),
      };
      return {
        notifications,
        deliver,
        service: new NotificationDeliveryExecutorService(
          {} as never,
          notifications as never,
          { deliver },
        ),
      };
    }

    it('decrypts the stored token into the delivery request', async () => {
      const { deliver, service } = executor();

      await expect(
        service.processAttempt(
          attemptWith(encryptPushToken('fcm-token-1')) as never,
        ),
      ).resolves.toBe('delivered');
      expect(deliver).toHaveBeenCalledWith(
        expect.objectContaining({ push: { token: 'fcm-token-1' } }),
      );
    });

    it('fails terminally for a device registered before tokens were stored', async () => {
      const { deliver, notifications, service } = executor();

      await expect(
        service.processAttempt(attemptWith(null) as never),
      ).resolves.toBe('failed');
      expect(deliver).not.toHaveBeenCalled();
      expect(notifications.markDeliveryFailed).toHaveBeenCalledWith(
        'attempt-1',
        {
          reason: 'notification_delivery_destination_unavailable',
          retryable: false,
        },
      );
    });
  });
});

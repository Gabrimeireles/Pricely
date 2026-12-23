import { createHash } from 'node:crypto';

import { ChannelNotificationDeliveryProvider } from '../../../src/notifications/channel-notification-delivery.provider';
import { LogEmailSender } from '../../../src/notifications/email/log-email-sender';
import { ResendEmailSender } from '../../../src/notifications/email/resend-email-sender';
import { NotificationsService } from '../../../src/notifications/notifications.service';

const sha256 = (value: string) =>
  createHash('sha256').update(value).digest('hex');

describe('envio de e-mail', () => {
  beforeAll(() => {
    process.env.EMAIL_LINK_SECRET = 'test-email-link-secret';
    process.env.WEB_APP_URL = 'https://app.pricely.test/';
  });
  afterEach(() => jest.restoreAllMocks());

  describe('ResendEmailSender', () => {
    const sender = new ResendEmailSender({
      apiKey: 're_test',
      from: 'Pricely <avisos@pricely.test>',
    });
    const message = {
      to: 'ana@exemplo.com',
      subject: 'Assunto',
      text: 'texto',
      html: '<p>texto</p>',
      unsubscribeUrl: 'https://app.pricely.test/descadastrar-email?token=u',
    };

    it('posts to the Resend API with the key, sender and List-Unsubscribe header', async () => {
      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(
          new Response(JSON.stringify({ id: 'email-1' }), { status: 200 }),
        );

      await expect(sender.send(message)).resolves.toEqual({ id: 'email-1' });

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe('https://api.resend.com/emails');
      expect((init.headers as Record<string, string>).Authorization).toBe(
        'Bearer re_test',
      );
      expect(
        (init.headers as Record<string, string>)['Idempotency-Key'],
      ).toBeUndefined();
      expect(JSON.parse(init.body as string)).toEqual(
        expect.objectContaining({
          from: 'Pricely <avisos@pricely.test>',
          to: ['ana@exemplo.com'],
          headers: { 'List-Unsubscribe': `<${message.unsubscribeUrl}>` },
        }),
      );
    });

    it.each([
      [429, true],
      [503, true],
      [422, false],
    ])(
      'maps HTTP %i to a failure with retryable=%s',
      async (status, retryable) => {
        jest
          .spyOn(global, 'fetch')
          .mockResolvedValue(new Response('{"message":"x"}', { status }));

        await expect(sender.send(message)).resolves.toEqual({
          failureReason: expect.stringContaining(`resend_http_${status}`),
          retryable,
        });
      },
    );

    it('sends the idempotency key so a retry does not mail twice', async () => {
      const fetchMock = jest
        .spyOn(global, 'fetch')
        .mockResolvedValue(new Response('{}', { status: 200 }));

      await sender.send({
        ...message,
        idempotencyKey: 'notification-delivery-a1',
      });

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(
        'notification-delivery-a1',
      );
    });

    it('treats a network error as retryable', async () => {
      jest.spyOn(global, 'fetch').mockRejectedValue(new Error('ECONNRESET'));

      await expect(sender.send(message)).resolves.toEqual({
        failureReason: expect.stringContaining('ECONNRESET'),
        retryable: true,
      });
    });
  });

  describe('LogEmailSender', () => {
    const previous = process.env.NODE_ENV;
    afterEach(() => {
      process.env.NODE_ENV = previous;
    });

    it('counts as sent outside production', async () => {
      process.env.NODE_ENV = 'development';
      await expect(
        new LogEmailSender().send({
          to: 'ana@exemplo.com',
          subject: 's',
          text: 't',
          html: 'h',
        }),
      ).resolves.toEqual({ id: 'log-only' });
    });

    it('is a terminal failure in production, so nothing pretends the mail went out', async () => {
      process.env.NODE_ENV = 'production';
      await expect(
        new LogEmailSender().send({
          to: 'ana@exemplo.com',
          subject: 's',
          text: 't',
          html: 'h',
        }),
      ).resolves.toEqual({
        failureReason: 'email_provider_not_configured',
        retryable: false,
      });
    });
  });

  describe('NotificationsService', () => {
    function prismaWith(existing: unknown = null) {
      return {
        userEmailNotificationDestination: {
          findUnique: jest.fn().mockResolvedValue(existing),
          create: jest.fn(({ data }) =>
            Promise.resolve({
              ...data,
              verifiedAt: null,
              unsubscribedAt: null,
            }),
          ),
          update: jest.fn(({ data }) =>
            Promise.resolve({ id: 'destination-1', ...data }),
          ),
        },
        userNotificationPreference: {
          upsert: jest.fn().mockResolvedValue({ emailEnabled: false }),
        },
      } as any;
    }

    it('emails the confirmation link built from WEB_APP_URL and the verification token', async () => {
      const emailSender = {
        send: jest.fn().mockResolvedValue({ id: 'email-1' }),
      };
      const service = new NotificationsService(prismaWith(), emailSender);

      const result = await service.requestEmailDestination(
        'user-1',
        'Ana@Exemplo.com',
      );

      expect(emailSender.send).toHaveBeenCalledWith(
        expect.objectContaining({
          to: 'ana@exemplo.com',
          text: expect.stringContaining(
            `https://app.pricely.test/confirmar-email?token=${encodeURIComponent(result.verificationToken!)}`,
          ),
        }),
      );
    });

    it('answers 503 and keeps the destination pending when the confirmation cannot be sent', async () => {
      const prisma = prismaWith();
      const emailSender = {
        send: jest.fn().mockResolvedValue({
          failureReason: 'resend_http_503',
          retryable: true,
        }),
      };
      const service = new NotificationsService(prisma, emailSender);

      await expect(
        service.requestEmailDestination('user-1', 'ana@exemplo.com'),
      ).rejects.toMatchObject({
        status: 503,
        message: 'Não foi possível enviar o e-mail de confirmação',
      });
      expect(
        prisma.userEmailNotificationDestination.create,
      ).toHaveBeenCalledWith({
        data: expect.objectContaining({ status: 'pending' }),
      });
    });

    it('stores the hash of the derived unsubscribe token so the emailed link resolves', async () => {
      const prisma = prismaWith();
      const service = new NotificationsService(prisma, {
        send: jest.fn().mockResolvedValue({}),
      });

      await service.requestEmailDestination('user-1', 'ana@exemplo.com');
      const created =
        prisma.userEmailNotificationDestination.create.mock.calls[0][0].data;
      const url = await service.unsubscribeUrlFor(created);

      const token = new URL(url).searchParams.get('token')!;
      expect(
        url.startsWith('https://app.pricely.test/descadastrar-email?token='),
      ).toBe(true);
      expect(sha256(token)).toBe(created.unsubscribeTokenHash);
      expect(
        prisma.userEmailNotificationDestination.update,
      ).not.toHaveBeenCalled();
    });

    it('rewrites a legacy random unsubscribe hash on the first email', async () => {
      const prisma = prismaWith();
      const service = new NotificationsService(prisma, { send: jest.fn() });

      const url = await service.unsubscribeUrlFor({
        id: 'destination-legacy',
        unsubscribeTokenHash: 'random-hash',
      });

      const token = new URL(url).searchParams.get('token')!;
      expect(
        prisma.userEmailNotificationDestination.update,
      ).toHaveBeenCalledWith({
        where: { id: 'destination-legacy' },
        data: { unsubscribeTokenHash: sha256(token) },
      });
    });
  });

  describe('ChannelNotificationDeliveryProvider', () => {
    const request = {
      attemptId: 'attempt-1',
      title: 'Preço menor',
      message: 'Arroz caiu <de> preço.',
      destination: { id: 'destination-1', label: 'an***@exemplo.com' },
    };

    function provider(send = jest.fn().mockResolvedValue({ id: 'email-1' })) {
      const pushSender = {
        send: jest.fn().mockResolvedValue({ id: 'push-1' }),
      };
      const notifications = { webAppUrl: () => 'https://app.pricely.test' };
      return {
        send,
        pushSender,
        provider: new ChannelNotificationDeliveryProvider(
          pushSender,
          { send },
          notifications as any,
        ),
      };
    }

    it('sends email attempts through the email sender with the unsubscribe link', async () => {
      const { send, pushSender, provider: p } = provider();

      const result = await p.deliver({
        ...request,
        channel: 'email',
        email: {
          to: 'ana@exemplo.com',
          unsubscribeUrl: 'https://app.pricely.test/descadastrar-email?token=u',
        },
      });

      expect(result).toEqual({ providerMessageId: 'email-1' });
      expect(pushSender.send).not.toHaveBeenCalled();
      const sent = send.mock.calls[0][0];
      expect(sent).toEqual(
        expect.objectContaining({
          to: 'ana@exemplo.com',
          subject: 'Preço menor',
          unsubscribeUrl: 'https://app.pricely.test/descadastrar-email?token=u',
        }),
      );
      expect(sent.idempotencyKey).toBe('notification-delivery-attempt-1');
      expect(sent.html).toContain('Arroz caiu &lt;de&gt; preço.');
      expect(sent.text).toContain(
        'https://app.pricely.test/descadastrar-email?token=u',
      );
    });

    it('passes the sender retryable flag through on failure', async () => {
      const { provider: p } = provider(
        jest.fn().mockResolvedValue({
          failureReason: 'resend_http_429',
          retryable: true,
        }),
      );

      await expect(
        p.deliver({
          ...request,
          channel: 'email',
          email: { to: 'ana@exemplo.com', unsubscribeUrl: 'u' },
        }),
      ).resolves.toEqual({ failureReason: 'resend_http_429', retryable: true });
    });

    it('sends push through the push sender, never the email sender', async () => {
      const { send, pushSender, provider: p } = provider();

      await p.deliver({
        ...request,
        channel: 'push',
        push: { token: 'fcm-token' },
      });

      expect(pushSender.send).toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    });
  });
});

import {
  HttpException,
  HttpStatus,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash } from 'bcryptjs';

import { AuthService } from '../../../src/auth/auth.service';
import {
  PASSWORD_ATTEMPT_LIMIT,
  PASSWORD_ATTEMPT_MAX_KEYS,
  PASSWORD_ATTEMPT_WINDOW_MS,
  PasswordAttemptLimiter,
} from '../../../src/auth/password-attempt-limiter';

describe('PasswordAttemptLimiter', () => {
  const blockedBy = (fn: () => void) => {
    try {
      fn();
    } catch (error) {
      return error as HttpException;
    }
    return null;
  };

  it('bloqueia depois do limite e libera quando a janela vence', () => {
    let now = 1_000;
    const limiter = new PasswordAttemptLimiter();
    limiter.now = () => now;

    for (let i = 0; i < PASSWORD_ATTEMPT_LIMIT; i++) limiter.consume('k');
    const blocked = blockedBy(() => limiter.consume('k'));
    expect(blocked?.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    expect(blocked?.getResponse()).toEqual(
      expect.objectContaining({
        retryAfterSeconds: PASSWORD_ATTEMPT_WINDOW_MS / 1000,
      }),
    );
    expect(blockedBy(() => limiter.consume('outra'))).toBeNull();

    now += PASSWORD_ATTEMPT_WINDOW_MS;
    expect(blockedBy(() => limiter.consume('k'))).toBeNull();
  });

  it('não passa do teto de chaves: descarta as mais antigas', () => {
    const limiter = new PasswordAttemptLimiter();
    for (let i = 0; i <= PASSWORD_ATTEMPT_MAX_KEYS; i++)
      limiter.consume(`k${i}`);

    const size = (limiter as unknown as { windows: Map<string, unknown> })
      .windows.size;
    expect(size).toBe(PASSWORD_ATTEMPT_MAX_KEYS);
  });
});

describe('AuthService.login com limite de tentativas', () => {
  async function setup() {
    const user = {
      id: 'user-1',
      email: 'cliente@pricely.local',
      passwordHash: await hash('senha-certa-123', 4),
      displayName: 'Cliente',
      role: 'customer',
      status: 'active',
    };
    const usersService = {
      findByEmail: jest.fn(async (email: string) =>
        email === user.email ? user : null,
      ),
      markSuccessfulLogin: jest.fn().mockResolvedValue(user),
      getProfileById: jest.fn().mockResolvedValue({ id: user.id }),
    };
    const jwtService = {
      signAsync: jest.fn().mockResolvedValue('jwt'),
    } as unknown as JwtService;
    const prisma = { userSession: { create: jest.fn().mockResolvedValue({}) } };
    const service = new AuthService(
      usersService as never,
      jwtService,
      prisma as never,
    );
    return { service, usersService };
  }

  it('depois de 10 senhas erradas recusa até a senha certa, sem consultar o banco', async () => {
    const { service, usersService } = await setup();
    for (let i = 0; i < PASSWORD_ATTEMPT_LIMIT; i++) {
      await expect(
        service.login({
          email: 'Cliente@Pricely.Local',
          password: 'errada-000',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    }
    usersService.findByEmail.mockClear();

    await expect(
      service.login({
        email: 'cliente@pricely.local',
        password: 'senha-certa-123',
      }),
    ).rejects.toMatchObject({ status: HttpStatus.TOO_MANY_REQUESTS });
    expect(usersService.findByEmail).not.toHaveBeenCalled();
  });

  it('login certo zera as falhas', async () => {
    const { service } = await setup();
    const fail = () =>
      expect(
        service.login({
          email: 'cliente@pricely.local',
          password: 'errada-000',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    for (let i = 0; i < PASSWORD_ATTEMPT_LIMIT - 1; i++) await fail();
    await service.login({
      email: 'cliente@pricely.local',
      password: 'senha-certa-123',
    });

    // Sem o reset, estas falhas somariam às anteriores e o login abaixo seria recusado.
    for (let i = 0; i < PASSWORD_ATTEMPT_LIMIT - 1; i++) await fail();
    await expect(
      service.login({
        email: 'cliente@pricely.local',
        password: 'senha-certa-123',
      }),
    ).resolves.toEqual(expect.objectContaining({ accessToken: 'jwt' }));
  });

  it('tentativas simultâneas não furam o limite', async () => {
    const { service } = await setup();
    const results = await Promise.allSettled(
      Array.from({ length: 30 }, () =>
        service.login({
          email: 'cliente@pricely.local',
          password: 'errada-000',
        }),
      ),
    );
    const statuses = results.map((r) =>
      r.status === 'rejected' ? (r.reason as HttpException).getStatus() : 200,
    );

    expect(statuses.filter((s) => s === HttpStatus.UNAUTHORIZED)).toHaveLength(
      PASSWORD_ATTEMPT_LIMIT,
    );
    expect(
      statuses.filter((s) => s === HttpStatus.TOO_MANY_REQUESTS),
    ).toHaveLength(30 - PASSWORD_ATTEMPT_LIMIT);
  });
});

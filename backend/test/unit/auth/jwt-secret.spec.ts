import { resolveJwtSecret } from '../../../src/auth/jwt-secret';

describe('resolveJwtSecret', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it.each([undefined, '', '   ', 'changeme-local-secret'])(
    'recusa em produção o segredo %p',
    (secret) => {
      process.env.NODE_ENV = 'production';
      if (secret === undefined) delete process.env.JWT_ACCESS_SECRET;
      else process.env.JWT_ACCESS_SECRET = secret;

      expect(() => resolveJwtSecret()).toThrow(
        'JWT_ACCESS_SECRET é obrigatório em produção',
      );
    },
  );

  it('usa o segredo definido em produção', () => {
    process.env.NODE_ENV = 'production';
    process.env.JWT_ACCESS_SECRET = 'a-real-secret';

    expect(resolveJwtSecret()).toBe('a-real-secret');
  });

  it('cai no padrão local fora de produção', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.JWT_ACCESS_SECRET;

    expect(resolveJwtSecret()).toBe('changeme-local-secret');
  });
});

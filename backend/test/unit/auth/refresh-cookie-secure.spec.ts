import { refreshCookieSecure } from '../../../src/auth/auth.controller';

describe('refreshCookieSecure', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
  });

  it.each([
    ['production', undefined, true],
    ['production', 'false', false],
    ['production', 'true', true],
    ['development', undefined, false],
    ['development', 'true', true],
  ])('NODE_ENV=%s AUTH_COOKIE_SECURE=%s → %s', (nodeEnv, flag, expected) => {
    process.env.NODE_ENV = nodeEnv;
    if (flag === undefined) delete process.env.AUTH_COOKIE_SECURE;
    else process.env.AUTH_COOKIE_SECURE = flag;

    expect(refreshCookieSecure()).toBe(expected);
  });
});

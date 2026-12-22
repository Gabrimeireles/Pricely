import { afterEach, describe, expect, it, vi } from 'vitest';

import { confirmEmailDestination, fetchEmailDestination } from './api';

describe('apiFetch response bodies', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('returns null for an empty 200 body and the object for JSON', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('', { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ email: 'ana@exemplo.com' }), {
          status: 200,
        }),
      );
    vi.stubGlobal('fetch', fetchMock);

    await expect(fetchEmailDestination('tok')).resolves.toBeNull();
    await expect(fetchEmailDestination('tok')).resolves.toEqual({
      email: 'ana@exemplo.com',
    });
  });

  it('puts the HTTP status on the thrown error', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValue(
          new Response(
            JSON.stringify({
              error: { message: 'Destino de email nao encontrado' },
            }),
            { status: 404 },
          ),
        ),
    );

    await expect(confirmEmailDestination('velho')).rejects.toMatchObject({
      status: 404,
      message: 'Destino de email nao encontrado',
    });
  });
});

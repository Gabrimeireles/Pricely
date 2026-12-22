import { Controller, Get, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { configureApp } from '../../../src/configure-app';

@Controller()
class ProbeController {
  @Get('big')
  big() {
    return {
      items: Array.from({ length: 200 }, (_, index) => `item-${index}`),
    };
  }

  @Get('small')
  small() {
    return { ok: true };
  }
}

describe('configureApp (a mesma config de main.ts)', () => {
  let app: INestApplication;
  const previousOrigins = process.env.CORS_ALLOWED_ORIGINS;

  beforeAll(async () => {
    process.env.CORS_ALLOWED_ORIGINS = 'https://app.example.com/';
    const moduleRef = await Test.createTestingModule({
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    if (previousOrigins === undefined) {
      delete process.env.CORS_ALLOWED_ORIGINS;
    } else {
      process.env.CORS_ALLOWED_ORIGINS = previousOrigins;
    }
    await app.close();
  });

  it('comprime respostas acima de 1 KB e deixa as pequenas como estão', async () => {
    const big = await request(app.getHttpServer())
      .get('/big')
      .set('Accept-Encoding', 'gzip')
      .expect(200);
    expect(big.headers['content-encoding']).toBe('gzip');
    expect(big.body.items).toHaveLength(200);

    const small = await request(app.getHttpServer())
      .get('/small')
      .set('Accept-Encoding', 'gzip')
      .expect(200);
    expect(small.headers['content-encoding']).toBeUndefined();
  });

  it('libera CORS só para as origens configuradas, normalizadas', async () => {
    const allowed = await request(app.getHttpServer())
      .options('/big')
      .set('Origin', 'https://app.example.com')
      .set('Access-Control-Request-Method', 'GET');
    expect(allowed.headers['access-control-allow-origin']).toBe(
      'https://app.example.com',
    );

    const denied = await request(app.getHttpServer())
      .options('/big')
      .set('Origin', 'https://evil.example.com')
      .set('Access-Control-Request-Method', 'GET');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });
});

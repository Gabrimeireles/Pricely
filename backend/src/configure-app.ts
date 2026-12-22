import type { INestApplication } from '@nestjs/common';
import compression from 'compression';

import { HttpExceptionFilter } from './common/errors/http-exception.filter';
import type { IncidentNotifierService } from './common/logging/incident-notifier.service';
import { AppValidationPipe } from './common/validation/validation.pipe';

const localWebOrigins = [
  'http://localhost:4174',
  'http://127.0.0.1:4174',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
];

/** Middleware, CORS, pipes e filtros do app: o mesmo em main.ts e nos testes de integração. */
export function configureApp(
  app: INestApplication,
  options: { incidentNotifier?: IncidentNotifierService } = {},
): void {
  // JSON de listagem passa de 1 KB fácil (ofertas: ~29 KB); compressão só acima de 1 KB.
  app.use(compression({ threshold: 1024 }));

  app.enableCors({
    origin: getCorsOrigins(),
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });

  app.useGlobalPipes(new AppValidationPipe());
  app.useGlobalFilters(new HttpExceptionFilter(options.incidentNotifier));
}

function getCorsOrigins(): string[] {
  const configuredOrigins = [
    ...(process.env.CORS_ALLOWED_ORIGINS ?? '').split(','),
    process.env.WEB_APP_URL,
  ];

  return Array.from(
    new Set(
      [...configuredOrigins, ...localWebOrigins]
        .map((origin) => normalizeCorsOrigin(origin))
        .filter((origin): origin is string => Boolean(origin)),
    ),
  );
}

function normalizeCorsOrigin(origin?: string): string | undefined {
  const trimmed = origin?.trim();

  if (!trimmed) {
    return undefined;
  }

  try {
    return new URL(trimmed).origin;
  } catch {
    return trimmed.replace(/\/+$/, '');
  }
}

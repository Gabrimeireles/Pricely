import './tracing';
import { config as loadEnv } from 'dotenv';
import { NestFactory } from '@nestjs/core';
import { Logger } from 'nestjs-pino';

import { IncidentNotifierService } from './common/logging/incident-notifier.service';
import { AppModule } from './app.module';
import { configureApp } from './configure-app';

loadEnv();

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  app.useLogger(app.get(Logger));
  configureApp(app, { incidentNotifier: app.get(IncidentNotifierService) });

  await app.listen(
    Number(process.env.PORT || 3000),
    process.env.APP_HOST || '0.0.0.0',
  );
}

void bootstrap();

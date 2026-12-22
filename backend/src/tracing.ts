// Primeiro import de main.ts: o OpenTelemetry só instrumenta http, express, pino,
// ioredis e Prisma se for registrado antes de eles serem carregados.
import { buildTelemetry } from './instrumentation';

const telemetry = buildTelemetry();
telemetry?.start();

if (telemetry) {
  // Envia o que falta e repassa o sinal: o listener `once` já saiu, então o padrão (encerrar) volta.
  process.once('SIGTERM', () => {
    void telemetry.shutdown().finally(() => process.kill(process.pid, 'SIGTERM'));
  });
}

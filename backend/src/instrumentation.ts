import { config as loadEnv } from 'dotenv';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { NodeSDK } from '@opentelemetry/sdk-node';
import { BatchSpanProcessor, NoopSpanProcessor } from '@opentelemetry/sdk-trace';
import { PrismaInstrumentation } from '@prisma/instrumentation';

loadEnv();

/**
 * Sem OTEL_EXPORTER_OTLP_ENDPOINT nada é exportado, mas os spans continuam sendo criados:
 * o trace_id segue indo para os logs (correlação funciona mesmo sem collector).
 */
export function buildTelemetry(env: NodeJS.ProcessEnv = process.env): NodeSDK | null {
  if (env.OTEL_SDK_DISABLED === 'true') {
    return null;
  }

  const exporting = Boolean(env.OTEL_EXPORTER_OTLP_ENDPOINT);

  return new NodeSDK({
    serviceName: env.OTEL_SERVICE_NAME ?? 'pricely-backend',
    // Sem collector: processador noop. Lista vazia faria o NodeSDK não registrar o TracerProvider
    // (spans viram no-op e o trace_id some dos logs); omitir cairia no OTEL_TRACES_EXPORTER=otlp padrão.
    spanProcessors: [
      exporting ? new BatchSpanProcessor({ exporter: new OTLPTraceExporter() }) : new NoopSpanProcessor(),
    ],
    metricReaders: exporting
      ? [
          new PeriodicExportingMetricReader({
            exporter: new OTLPMetricExporter(),
            // O reader criado à mão ignora a env; sem isto o intervalo fica fixo em 60s.
            exportIntervalMillis: Number(env.OTEL_METRIC_EXPORT_INTERVAL ?? 60_000),
          }),
        ]
      : [],
    instrumentations: [
      getNodeAutoInstrumentations({
        // fs e dns geram um span por leitura de arquivo/resolução: ruído sem valor de diagnóstico.
        '@opentelemetry/instrumentation-fs': { enabled: false },
        '@opentelemetry/instrumentation-dns': { enabled: false },
        '@opentelemetry/instrumentation-net': { enabled: false },
      }),
      new PrismaInstrumentation(),
    ],
  });
}

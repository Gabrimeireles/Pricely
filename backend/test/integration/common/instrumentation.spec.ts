import { NodeSDK } from '@opentelemetry/sdk-node';

import { buildTelemetry } from '../../../src/instrumentation';

describe('buildTelemetry', () => {
  it('desliga tudo com OTEL_SDK_DISABLED', () => {
    expect(buildTelemetry({ OTEL_SDK_DISABLED: 'true' })).toBeNull();
  });

  it('cria o SDK com e sem collector configurado', () => {
    expect(buildTelemetry({})).toBeInstanceOf(NodeSDK);
    expect(buildTelemetry({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://localhost:4318' })).toBeInstanceOf(NodeSDK);
  });
});

import { trace, Tracer } from "@opentelemetry/api";
import { OTLPTraceExporter } from "@opentelemetry/exporter-trace-otlp-http";
import { resourceFromAttributes } from "@opentelemetry/resources";
import { NodeSDK } from "@opentelemetry/sdk-node";

let sdkInstance: NodeSDK | null = null;

export function initTelemetry(serviceName = "ai-dev-portal-backend"): NodeSDK | null {
  if (sdkInstance) {
    return sdkInstance;
  }

  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint) {
    return null;
  }

  const exporter = new OTLPTraceExporter({
    url: `${endpoint.replace(/\/$/, "")}/v1/traces`,
  });

  sdkInstance = new NodeSDK({
    resource: resourceFromAttributes({
      "service.name": serviceName,
      "deployment.environment": process.env.NODE_ENV ?? "development",
    }),
    traceExporter: exporter,
  });

  sdkInstance.start();
  return sdkInstance;
}

export function getPortalTracer(scope = "ai-dev-portal"): Tracer {
  return trace.getTracer(scope);
}

export async function shutdownTelemetry(): Promise<void> {
  if (sdkInstance) {
    await sdkInstance.shutdown();
    sdkInstance = null;
  }
}

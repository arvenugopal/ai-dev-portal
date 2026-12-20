import { renderPortalHtml } from "../../app/src/renderPortalHtml";
import { createPortalApp } from "./app";
import { initTelemetry, shutdownTelemetry } from "./telemetry/otel";

async function main(): Promise<void> {
  initTelemetry("ai-dev-portal-backend");
  const port = Number(process.env.PORT ?? 7007);
  const runtime = await createPortalApp({
    renderHtml: renderPortalHtml,
  });

  const server = runtime.app.listen(port, "0.0.0.0", () => {
    console.log(
      `ai-dev-portal listening on http://localhost:${port} (${runtime.backstagePlugins.length} Backstage plugins registered)`,
    );
  });

  const handleShutdown = async () => {
    server.close();
    await runtime.close();
    await shutdownTelemetry();
    process.exit(0);
  };

  process.on("SIGINT", handleShutdown);
  process.on("SIGTERM", handleShutdown);
}

main().catch((err) => {
  console.error("Failed to start ai-dev-portal backend:", err);
  process.exit(1);
});

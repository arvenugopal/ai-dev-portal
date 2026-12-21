import express from "express";

export function createApp() {
  const app = express();
  app.get("/healthz", (_req, res) => {
    res.json({ status: "ok", service: "{{ values.name }}", cloud: "{{ values.cloud }}" });
  });
  return app;
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, () => console.log(`Listening on ${port}`));
}

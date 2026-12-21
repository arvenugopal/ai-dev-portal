import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 30000,
  retries: 0,
  use: {
    baseURL: "http://127.0.0.1:7017",
    headless: true,
  },
  webServer: {
    command:
      "npm run build && PORT=7017 AI_PROVIDER_MODE=mock STORAGE_MODE=sqlite node dist/packages/backend/src/index.js",
    url: "http://127.0.0.1:7017/healthz",
    reuseExistingServer: !process.env.CI,
    timeout: 60000,
  },
});

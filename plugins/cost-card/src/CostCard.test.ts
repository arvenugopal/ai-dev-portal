import express from "express";
import http from "node:http";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import request from "supertest";
import { CostCard } from "./CostCard";
import { createCostCardRouter, fetchServiceCost } from "./api";

describe("cost-card plugin", () => {
  test("falls back cleanly to offline sample data when cloud-control-plane is absent", async () => {
    const summary = await fetchServiceCost({
      entityName: "payments-ledger-api",
      controlPlaneBaseUrl: "http://127.0.0.1:59999",
      offlineFallback: true,
    });
    expect(summary.source).toBe("offline-sample");
    expect(summary.mtdSpendUsd).toBe(775);

    const html = renderToStaticMarkup(React.createElement(CostCard, { cost: summary }));
    expect(html).toContain("Cloud Cost &amp; Compliance (AWS)");
    expect(html).toContain("$775.00");
  });

  test("queries live cloud-control-plane API when reachable", async () => {
    const mockServer = http.createServer((_req, res) => {
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          cloud: "gcp",
          costCenter: "cc-live-900",
          mtdSpendUsd: 912.5,
          forecastMonthEndUsd: 1825,
          monthlyBudgetUsd: 2000,
          potentialMonthlySavingsUsd: 120,
          compliancePercent: 98,
        }),
      );
    });
    await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
    const addr = mockServer.address() as { port: number };

    try {
      const app = express();
      app.use("/api/cost-card", createCostCardRouter(`http://127.0.0.1:${addr.port}`));
      const res = await request(app).get("/api/cost-card/entities/customer-onboarding-svc");
      expect(res.status).toBe(200);
      expect(res.body.source).toBe("cloud-control-plane");
      expect(res.body.mtdSpendUsd).toBe(912.5);
    } finally {
      await new Promise<void>((resolve) => mockServer.close(() => resolve()));
    }
  });
});

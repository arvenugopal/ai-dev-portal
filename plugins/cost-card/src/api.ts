import express, { Router } from "express";

export interface ServiceCostSummary {
  entityName: string;
  cloud: "aws" | "azure" | "gcp";
  costCenter: string;
  mtdSpendUsd: number;
  forecastMonthEndUsd: number;
  monthlyBudgetUsd: number;
  potentialMonthlySavingsUsd: number;
  compliancePercent: number;
  source: "cloud-control-plane" | "offline-sample";
}

const SAMPLE_COSTS: Record<string, Omit<ServiceCostSummary, "entityName" | "source">> = {
  "payments-ledger-api": {
    cloud: "aws",
    costCenter: "cc-payments-101",
    mtdSpendUsd: 775,
    forecastMonthEndUsd: 1550,
    monthlyBudgetUsd: 1800,
    potentialMonthlySavingsUsd: 95,
    compliancePercent: 100,
  },
  "customer-onboarding-svc": {
    cloud: "gcp",
    costCenter: "cc-retail-204",
    mtdSpendUsd: 500,
    forecastMonthEndUsd: 1000,
    monthlyBudgetUsd: 1200,
    potentialMonthlySavingsUsd: 0,
    compliancePercent: 100,
  },
  "fraud-scoring-worker": {
    cloud: "azure",
    costCenter: "cc-risk-302",
    mtdSpendUsd: 450,
    forecastMonthEndUsd: 900,
    monthlyBudgetUsd: 1000,
    potentialMonthlySavingsUsd: 48,
    compliancePercent: 85,
  },
  "ai-dev-portal-backend": {
    cloud: "aws",
    costCenter: "cc-platform-001",
    mtdSpendUsd: 320,
    forecastMonthEndUsd: 640,
    monthlyBudgetUsd: 800,
    potentialMonthlySavingsUsd: 20,
    compliancePercent: 100,
  },
};

export async function fetchServiceCost(options: {
  entityName: string;
  costCenter?: string;
  cloud?: "aws" | "azure" | "gcp";
  controlPlaneBaseUrl?: string;
  offlineFallback?: boolean;
}): Promise<ServiceCostSummary> {
  const baseUrl = options.controlPlaneBaseUrl ?? process.env.CLOUD_CONTROL_PLANE_URL;
  const allowFallback = options.offlineFallback ?? true;

  if (baseUrl) {
    try {
      const response = await fetch(
        `${baseUrl.replace(/\/$/, "")}/api/v1/finops/summary?app=${encodeURIComponent(options.entityName)}`,
        { signal: AbortSignal.timeout(1200) },
      );
      if (response.ok) {
        const data = (await response.json()) as Partial<ServiceCostSummary>;
        return {
          entityName: options.entityName,
          cloud: data.cloud ?? options.cloud ?? "aws",
          costCenter: data.costCenter ?? options.costCenter ?? "cc-shared",
          mtdSpendUsd: Number(data.mtdSpendUsd ?? 0),
          forecastMonthEndUsd: Number(data.forecastMonthEndUsd ?? 0),
          monthlyBudgetUsd: Number(data.monthlyBudgetUsd ?? 1000),
          potentialMonthlySavingsUsd: Number(data.potentialMonthlySavingsUsd ?? 0),
          compliancePercent: Number(data.compliancePercent ?? 100),
          source: "cloud-control-plane",
        };
      }
    } catch {
      if (!allowFallback) {
        throw new Error(`Failed to fetch cost summary from cloud-control-plane at ${baseUrl}`);
      }
    }
  }

  const sample = SAMPLE_COSTS[options.entityName] ?? {
    cloud: options.cloud ?? "gcp",
    costCenter: options.costCenter ?? "cc-sandbox",
    mtdSpendUsd: 185,
    forecastMonthEndUsd: 370,
    monthlyBudgetUsd: 500,
    potentialMonthlySavingsUsd: 15,
    compliancePercent: 100,
  };

  return {
    entityName: options.entityName,
    ...sample,
    source: "offline-sample",
  };
}

export function createCostCardRouter(controlPlaneBaseUrl?: string): Router {
  const router = express.Router();

  router.get("/entities/:name", async (req, res) => {
    const cloudParam =
      req.query.cloud === "aws" || req.query.cloud === "azure" || req.query.cloud === "gcp"
        ? req.query.cloud
        : undefined;
    const costCenter =
      typeof req.query.costCenter === "string" ? req.query.costCenter : undefined;

    const summary = await fetchServiceCost({
      entityName: req.params.name,
      cloud: cloudParam,
      costCenter,
      controlPlaneBaseUrl,
      offlineFallback: true,
    });
    res.json(summary);
  });

  return router;
}

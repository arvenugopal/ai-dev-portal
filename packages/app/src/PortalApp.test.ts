import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PortalEntityView } from "./PortalApp";
import { renderPortalHtml } from "./renderPortalHtml";

describe("packages/app frontend composition", () => {
  test("PortalEntityView composes all 5 Backstage plugins cleanly", () => {
    const html = renderToStaticMarkup(
      React.createElement(PortalEntityView, {
        entityRef: "component:default/payments-ledger-api",
        autonomy: {
          entityRef: "component:default/payments-ledger-api",
          mode: "CRAWL",
          riskTier: "critical",
          maxDailyAiCostUsd: 15,
          updatedBy: "user:default/lead-sam",
          updatedAt: new Date().toISOString(),
        },
        latestAiAction: null,
        pipelineRuns: [],
        cost: {
          entityName: "payments-ledger-api",
          cloud: "aws",
          costCenter: "cc-payments-101",
          mtdSpendUsd: 775,
          forecastMonthEndUsd: 1550,
          monthlyBudgetUsd: 1800,
          potentialMonthlySavingsUsd: 95,
          compliancePercent: 100,
          source: "offline-sample",
        },
        dora: {
          entityRef: "component:default/payments-ledger-api",
          windowDays: 30,
          totalDeployments: 2,
          successfulDeployments: 2,
          failedDeployments: 0,
          deploymentFrequencyPerWeek: 0.47,
          leadTimeHours: 0.75,
          changeFailureRatePercent: 0,
          mttrHours: 0,
          aiSuggestionsRated: 1,
          aiAcceptanceRatePercent: 100,
          totalAiAndDeployCostUsd: 0.65,
          costPerSuccessfulChangeUsd: 0.325,
          incidentCount: 0,
          byCloud: {
            aws: { count: 2, avgLeadTimeHours: 0.75 },
            azure: { count: 0, avgLeadTimeHours: 0 },
            gcp: { count: 0, avgLeadTimeHours: 0 },
          },
        },
      }),
    );
    expect(html).toContain("AI Autonomy Policy");
    expect(html).toContain("AI Engineering Assistant");
    expect(html).toContain("Native CI/CD &amp; Security Gates");
    expect(html).toContain("Cloud Cost &amp; Compliance (AWS)");
    expect(html).toContain("Delivery &amp; AI Value Metrics");
  });

  test("renderPortalHtml emits full single-page portal markup", () => {
    const html = renderPortalHtml();
    expect(html).toContain("<title>AI Developer Portal</title>");
    expect(html).toContain("Create Service — Golden Paths");
    expect(html).toContain("/api/scaffolder/tasks");
  });
});

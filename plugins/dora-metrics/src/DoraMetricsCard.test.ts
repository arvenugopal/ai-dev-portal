import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DoraMetricsCard } from "./DoraMetricsCard";

describe("DoraMetricsCard frontend plugin", () => {
  test("renders DORA metrics and multi-cloud breakdown", () => {
    const html = renderToStaticMarkup(
      React.createElement(DoraMetricsCard, {
        summary: {
          entityRef: null,
          windowDays: 30,
          totalDeployments: 6,
          successfulDeployments: 5,
          failedDeployments: 1,
          deploymentFrequencyPerWeek: 1.4,
          leadTimeHours: 1.5,
          changeFailureRatePercent: 16.67,
          mttrHours: 0.75,
          aiSuggestionsRated: 4,
          aiAcceptanceRatePercent: 75,
          totalAiAndDeployCostUsd: 2.15,
          costPerSuccessfulChangeUsd: 0.43,
          incidentCount: 1,
          byCloud: {
            aws: { count: 2, avgLeadTimeHours: 1.2 },
            azure: { count: 2, avgLeadTimeHours: 1.8 },
            gcp: { count: 2, avgLeadTimeHours: 1.1 },
          },
        },
      }),
    );
    expect(html).toContain("Lead Time: 1.5 hrs");
    expect(html).toContain("AI Acceptance Rate: 75%");
    expect(html).toContain("AWS deploys: 2 | Azure deploys: 2 | GCP deploys: 2");
  });
});

import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AutonomyCard, describeAutonomyMode } from "./AutonomyCard";

describe("AutonomyCard frontend plugin", () => {
  test("renders mode, risk tier, daily cap, and interactive controls", () => {
    const html = renderToStaticMarkup(
      React.createElement(AutonomyCard, {
        entityRef: "component:default/customer-onboarding-svc",
        mode: "WALK",
        riskTier: "medium",
        maxDailyAiCostUsd: 25,
        updatedBy: "user:default/lead-sam",
      }),
    );
    expect(html).toContain("AI Autonomy Policy");
    expect(html).toContain("WALK");
    expect(html).toContain("medium");
    expect(html).toContain("$25.00");
    expect(html).toContain("Set CRAWL");
    expect(html).toContain("Set RUN");
  });

  test("describes critical risk tier human authorization requirement", () => {
    const description = describeAutonomyMode("RUN", "critical");
    expect(description).toContain("security-approvers sign-off required");
  });
});

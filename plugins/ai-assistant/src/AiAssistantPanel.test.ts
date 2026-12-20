import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AiAssistantPanel } from "./AiAssistantPanel";

describe("AiAssistantPanel frontend plugin", () => {
  test("renders all 5 developer quick actions and output box", () => {
    const html = renderToStaticMarkup(
      React.createElement(AiAssistantPanel, {
        entityRef: "component:default/customer-onboarding-svc",
        latestAction: {
          id: "act-1",
          entityRef: "component:default/customer-onboarding-svc",
          actionType: "explain",
          actor: "user:default/dev-alex",
          model: "portal-fast",
          promptHash: "abcd1234",
          promptTokens: 100,
          completionTokens: 80,
          costUsd: 0.0042,
          summary: "Architecture overview",
          generatedContent: "FastAPI microservice with GCP Cloud Deploy.",
          accepted: true,
          policyMode: "WALK",
          requiresHumanApproval: true,
          createdAt: new Date().toISOString(),
        },
      }),
    );
    expect(html).toContain("Explain Service");
    expect(html).toContain("Write Unit Tests");
    expect(html).toContain("Review Pull Request");
    expect(html).toContain("Draft Runbook");
    expect(html).toContain("Summarize Latest Incident");
    expect(html).toContain("portal-fast");
  });
});

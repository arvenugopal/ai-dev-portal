import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PipelineStatusCard } from "./PipelineStatusCard";

describe("PipelineStatusCard frontend plugin", () => {
  test("renders stages and security scan badges", () => {
    const html = renderToStaticMarkup(
      React.createElement(PipelineStatusCard, {
        entityRef: "component:default/payments-ledger-api",
        runs: [
          {
            id: "run-1",
            entityRef: "component:default/payments-ledger-api",
            cloud: "aws",
            provider: "aws-codepipeline",
            pipelineId: "payments-ledger-api-codepipeline",
            runNumber: 17,
            status: "succeeded",
            deployTarget: "eks-helm",
            stages: [
              { name: "Validate & Semgrep", status: "succeeded" },
              { name: "Helm Deploy EKS", status: "succeeded" },
            ],
            security: {
              sastFindings: 0,
              vulnCritical: 0,
              vulnHigh: 0,
              iacFailed: 0,
              sbomUri: "s3://sample/sbom.json",
              cosignVerified: true,
              gatePassed: true,
            },
            recordedAt: new Date().toISOString(),
          },
        ],
      }),
    );
    expect(html).toContain("aws-codepipeline (AWS)");
    expect(html).toContain("Security Gate: PASSED");
    expect(html).toContain("Cosign: signed");
  });
});

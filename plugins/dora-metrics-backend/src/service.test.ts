import express from "express";
import request from "supertest";
import { createPortalDatabase } from "../../../packages/backend/src/storage/database";
import { AiAssistantService } from "../../ai-assistant-backend/src/service";
import { AutonomyService } from "../../autonomy-backend/src/service";
import { createDoraMetricsRouter } from "./router";
import {
  DoraMetricsService,
  normalizeAwsCodePipelineExecution,
  normalizeAzurePipelineRun,
  normalizeGcpCloudDeployRollout,
} from "./service";

describe("dora-metrics-backend collectors & analytics", () => {
  test("ingests AWS/Azure/GCP pipeline runs + incidents + AI acceptance rate accurately", async () => {
    const db = await createPortalDatabase({ mode: "sqlite", sqlitePath: ":memory:" });
    const autonomy = new AutonomyService(db);
    const assistant = new AiAssistantService(db, autonomy, {
      providerMode: "mock",
      baseUrl: "http://localhost:4000",
      defaultModel: "portal-default",
      codeReviewModel: "portal-code-review",
      fastModel: "portal-fast",
    });
    const dora = new DoraMetricsService(db);

    const app = express();
    app.use("/api/dora", createDoraMetricsRouter(dora));

    const awsEvent = normalizeAwsCodePipelineExecution({
      entityRef: "component:default/payments-ledger-api",
      pipelineName: "payments-ledger-api-codepipeline",
      executionId: "exec-1",
      commitSha: "aaa111",
      status: "Succeeded",
      durationSeconds: 3600,
    });
    const azEvent = normalizeAzurePipelineRun({
      entityRef: "component:default/fraud-scoring-worker",
      definitionName: "fraud-scoring-azure-pipeline",
      runId: "run-9",
      commitSha: "bbb222",
      result: "succeeded",
      durationSeconds: 7200,
    });
    const gcpEvent = normalizeGcpCloudDeployRollout({
      entityRef: "component:default/customer-onboarding-svc",
      deliveryPipeline: "customer-onboarding-clouddeploy",
      rolloutId: "roll-4",
      commitSha: "ccc333",
      targetId: "prod",
      state: "SUCCEEDED",
      leadTimeSeconds: 1800,
    });

    const r1 = await request(app).post("/api/dora/deployments").send(awsEvent);
    expect(r1.status).toBe(201);
    await request(app).post("/api/dora/deployments").send(azEvent);
    await request(app).post("/api/dora/deployments").send(gcpEvent);

    // Record incident tied to AWS deployment lasting 2 hours
    const incRes = await request(app).post("/api/dora/incidents").send({
      entityRef: "component:default/payments-ledger-api",
      severity: "sev2",
      title: "DB connection pool spike",
      openedAt: "2026-12-20T10:00:00.000Z",
      resolvedAt: "2026-12-20T12:00:00.000Z",
      causeDeploymentId: r1.body.id,
    });
    expect(incRes.status).toBe(201);

    // Record 2 AI actions (1 accepted, 1 rejected -> 50% acceptance)
    const a1 = await assistant.invokeAction({
      entityRef: "component:default/payments-ledger-api",
      actionType: "explain",
      actor: "user:default/dev-alex",
    });
    await assistant.recordFeedback(a1.id, true);
    const a2 = await assistant.invokeAction({
      entityRef: "component:default/payments-ledger-api",
      actionType: "review-pr",
      actor: "user:default/dev-alex",
    });
    await assistant.recordFeedback(a2.id, false);

    const summaryRes = await request(app).get("/api/dora/summary?windowDays=30");
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.totalDeployments).toBe(3);
    expect(summaryRes.body.mttrHours).toBe(2);
    expect(summaryRes.body.changeFailureRatePercent).toBeCloseTo(33.33, 1);
    expect(summaryRes.body.aiAcceptanceRatePercent).toBe(50);
    expect(summaryRes.body.byCloud.aws.count).toBe(1);
    expect(summaryRes.body.byCloud.azure.count).toBe(1);
    expect(summaryRes.body.byCloud.gcp.count).toBe(1);

    await db.close();
  });
});

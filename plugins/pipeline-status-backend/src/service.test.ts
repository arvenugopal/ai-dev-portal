import express from "express";
import request from "supertest";
import { createPortalDatabase } from "../../../packages/backend/src/storage/database";
import { createPipelineStatusRouter } from "./router";
import { PipelineStatusService } from "./service";

describe("pipeline-status-backend API", () => {
  test("stores multi-cloud runs and computes security gate status accurately", async () => {
    const db = await createPortalDatabase({ mode: "sqlite", sqlitePath: ":memory:" });
    const service = new PipelineStatusService(db);
    const app = express();
    app.use("/api/pipeline-status", createPipelineStatusRouter(service));

    const cleanRes = await request(app).post("/api/pipeline-status/runs").send({
      entityRef: "component:default/customer-onboarding-svc",
      cloud: "gcp",
      provider: "gcp-cloudbuild",
      pipelineId: "customer-onboarding-clouddeploy",
      runNumber: 42,
      status: "waiting_approval",
      deployTarget: "gke-prod (requireApproval)",
      stages: [
        { name: "Cloud Build & Scans", status: "succeeded" },
        { name: "Cloud Deploy dev -> stage", status: "succeeded" },
        { name: "Prod Manual Approval", status: "waiting_approval" },
      ],
      sastFindings: 0,
      vulnCritical: 0,
      vulnHigh: 1,
      iacFailed: 0,
      sbomUri: "gs://sample-artifacts/sbom-42.spdx.json",
      cosignVerified: true,
    });
    expect(cleanRes.status).toBe(201);
    expect(cleanRes.body.security.gatePassed).toBe(true);

    const listRes = await request(app).get(
      "/api/pipeline-status/entities/component/default/customer-onboarding-svc",
    );
    expect(listRes.status).toBe(200);
    expect(listRes.body.runs).toHaveLength(1);
    expect(listRes.body.runs[0].stages[2].status).toBe("waiting_approval");

    await db.close();
  });
});

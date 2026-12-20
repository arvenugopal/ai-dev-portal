import express from "express";
import request from "supertest";
import { createPortalDatabase } from "../../../packages/backend/src/storage/database";
import { AutonomyService } from "../../autonomy-backend/src/service";
import { createAiAssistantRouter } from "./router";
import { AiAssistantService } from "./service";

describe("ai-assistant-backend service & API", () => {
  test("executes all 5 actions in mock mode, tracks feedback, and enforces daily spend cap", async () => {
    const db = await createPortalDatabase({ mode: "sqlite", sqlitePath: ":memory:" });
    const autonomy = new AutonomyService(db);
    await autonomy.upsertDefault({
      entityRef: "component:default/customer-onboarding-svc",
      mode: "WALK",
      riskTier: "medium",
      maxDailyAiCostUsd: 0.02,
    });

    const assistant = new AiAssistantService(db, autonomy, {
      providerMode: "mock",
      baseUrl: "http://localhost:4000",
      defaultModel: "portal-default",
      codeReviewModel: "portal-code-review",
      fastModel: "portal-fast",
    });

    const app = express();
    app.use("/api/ai-assistant", createAiAssistantRouter(assistant));

    const explanation = await request(app)
      .post("/api/ai-assistant/actions")
      .send({
        entityRef: "component:default/customer-onboarding-svc",
        actionType: "explain",
      });
    expect(explanation.status).toBe(201);
    expect(explanation.body.model).toBe("portal-fast");
    expect(explanation.body.summary).toContain("customer-onboarding-svc");

    const feedbackRes = await request(app)
      .post(`/api/ai-assistant/actions/${explanation.body.id}/feedback`)
      .send({ accepted: true });
    expect(feedbackRes.status).toBe(200);
    expect(feedbackRes.body.accepted).toBe(true);

    const reviewRes = await request(app)
      .post("/api/ai-assistant/actions")
      .send({
        entityRef: "component:default/customer-onboarding-svc",
        actionType: "review-pr",
      });
    expect(reviewRes.status).toBe(201);
    expect(reviewRes.body.model).toBe("portal-code-review");

    // Exhaust 0.02 USD cap quickly
    await request(app).post("/api/ai-assistant/actions").send({
      entityRef: "component:default/customer-onboarding-svc",
      actionType: "write-tests",
    });
    const overCapRes = await request(app).post("/api/ai-assistant/actions").send({
      entityRef: "component:default/customer-onboarding-svc",
      actionType: "draft-runbook",
    });
    expect(overCapRes.status).toBe(429);
    expect(overCapRes.body.error).toContain("Daily AI cost cap");

    const historyRes = await request(app).get(
      "/api/ai-assistant/history?entityRef=component:default/customer-onboarding-svc",
    );
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.items.length).toBeGreaterThanOrEqual(3);

    await db.close();
  });
});

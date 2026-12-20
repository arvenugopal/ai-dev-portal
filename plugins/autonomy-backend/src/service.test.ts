import express from "express";
import request from "supertest";
import { createPortalDatabase } from "../../../packages/backend/src/storage/database";
import { createAutonomyRouter } from "./router";
import { AutonomyService } from "./service";

describe("autonomy-backend service & API", () => {
  test("enforces RBAC on policy updates, audits changes, and evaluates risk tiers", async () => {
    const db = await createPortalDatabase({ mode: "sqlite", sqlitePath: ":memory:" });
    const service = new AutonomyService(db);
    await service.upsertDefault({
      entityRef: "component:default/payments-ledger-api",
      mode: "CRAWL",
      riskTier: "critical",
    });

    const app = express();
    app.use("/api/autonomy", createAutonomyRouter(service));

    // Plain developer cannot change autonomy mode
    const devRes = await request(app)
      .put("/api/autonomy/entities/component/default/payments-ledger-api")
      .set("x-portal-user", "dev-alex")
      .set("x-portal-groups", "developers")
      .send({ mode: "WALK", riskTier: "critical", reason: "Try self-elevate" });
    expect(devRes.status).toBe(403);

    // Tech lead alone cannot elevate a CRITICAL service beyond CRAWL
    const leadRes = await request(app)
      .put("/api/autonomy/entities/component/default/payments-ledger-api")
      .set("x-portal-user", "lead-casey")
      .set("x-portal-groups", "tech-leads")
      .send({ mode: "WALK", riskTier: "critical", reason: "Need PR drafts" });
    expect(leadRes.status).toBe(403);

    // Security approver can update critical service and record audit trail
    const secRes = await request(app)
      .put("/api/autonomy/entities/component/default/payments-ledger-api")
      .set("x-portal-user", "lead-sam")
      .set("x-portal-groups", "tech-leads,security-approvers")
      .send({ mode: "WALK", riskTier: "critical", reason: "Security committee sign-off" });
    expect(secRes.status).toBe(200);
    expect(secRes.body.mode).toBe("WALK");

    // Critical risk tier ALWAYS requires human approval even in WALK or RUN
    const evalRes = await request(app)
      .post("/api/autonomy/evaluate")
      .send({
        entityRef: "component:default/payments-ledger-api",
        action: "apply_terraform",
        environment: "stage",
      });
    expect(evalRes.status).toBe(200);
    expect(evalRes.body.decision).toBe("needs_approval");
    expect(evalRes.body.requiredRole).toBe("security-approvers");

    // Audit log recorded exact transition
    const auditRes = await request(app).get(
      "/api/autonomy/audit?entityRef=component:default/payments-ledger-api",
    );
    expect(auditRes.status).toBe(200);
    expect(auditRes.body.items).toHaveLength(1);
    expect(auditRes.body.items[0].previousMode).toBe("CRAWL");
    expect(auditRes.body.items[0].newMode).toBe("WALK");

    await db.close();
  });
});

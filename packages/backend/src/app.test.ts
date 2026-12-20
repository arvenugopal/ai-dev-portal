import request from "supertest";
import { renderPortalHtml } from "../../app/src/renderPortalHtml";
import { createPortalApp } from "./app";

describe("packages/backend full New Backend System integration", () => {
  test("boots all 4 Backstage plugins, seeds catalog, checks RBAC permissions, and serves UI", async () => {
    const runtime = await createPortalApp({
      sqlitePath: ":memory:",
      renderHtml: renderPortalHtml,
    });

    try {
      expect(runtime.backstagePlugins.map((p) => p.$$type)).toHaveLength(4);

      const health = await request(runtime.app).get("/healthz");
      expect(health.status).toBe(200);
      expect(health.body.status).toBe("ok");

      const uiRes = await request(runtime.app).get("/");
      expect(uiRes.status).toBe(200);
      expect(uiRes.text).toContain("Software Catalog");

      // Catalog seeded from disk YAML components
      const catalogRes = await request(runtime.app).get("/api/catalog/entities");
      expect(catalogRes.status).toBe(200);
      expect(catalogRes.body.items.length).toBeGreaterThanOrEqual(4);

      // Permission policy rejects critical elevation from plain developer
      const deniedPerm = await request(runtime.app)
        .post("/api/permissions/check")
        .set("x-portal-user", "dev-alex")
        .set("x-portal-groups", "developers")
        .send({ permission: "portal.autonomy.approve_critical" });
      expect(deniedPerm.status).toBe(200);
      expect(deniedPerm.body.result).toBe("DENY");

      // Permission policy allows security-approvers
      const allowedPerm = await request(runtime.app)
        .post("/api/permissions/check")
        .set("x-portal-user", "lead-sam")
        .set("x-portal-groups", "security-approvers")
        .send({ permission: "portal.autonomy.approve_critical" });
      expect(allowedPerm.status).toBe(200);
      expect(allowedPerm.body.result).toBe("ALLOW");

      // Scaffolder creates service + registers catalog, autonomy, DORA, and pipeline state
      const created = await request(runtime.app)
        .post("/api/scaffolder/tasks")
        .send({
          name: "checkout-api",
          description: "GCP Cloud Deploy checkout API",
          template: "python-fastapi",
          cloud: "gcp",
          owner: "payments-team",
          costCenter: "cc-payments-101",
        });
      expect(created.status).toBe(201);
      expect(created.body.entityRef).toBe("component:default/checkout-api");
      expect(created.body.deployTarget).toContain("Cloud Deploy");

      const newEntity = await request(runtime.app).get(
        "/api/catalog/entities/component/default/checkout-api",
      );
      expect(newEntity.status).toBe(200);
      expect(newEntity.body.cloud).toBe("gcp");
    } finally {
      await runtime.close();
    }
  });
});

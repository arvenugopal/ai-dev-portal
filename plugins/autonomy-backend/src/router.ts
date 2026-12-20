import express, { Request, Response, Router } from "express";
import { createBackendPlugin, coreServices } from "@backstage/backend-plugin-api";
import { z } from "zod";
import { AutonomyService } from "./service";

const UpdateAutonomySchema = z.object({
  mode: z.enum(["CRAWL", "WALK", "RUN"]),
  riskTier: z.enum(["low", "medium", "critical"]),
  maxDailyAiCostUsd: z.number().positive().max(1000).optional(),
  reason: z.string().min(3).max(500).default("Policy updated via Backstage portal"),
});

const EvaluateSchema = z.object({
  entityRef: z.string().min(3),
  action: z.string().min(1),
  environment: z.enum(["sandbox", "dev", "stage", "prod"]).optional(),
  isReadOnly: z.boolean().optional(),
});

interface RequestIdentity {
  userRef?: string;
  groups?: string[];
}

function getIdentity(req: Request, res: Response): { userRef: string; groups: string[] } {
  const fromLocals = res.locals.portalIdentity as RequestIdentity | undefined;
  if (fromLocals?.userRef && Array.isArray(fromLocals.groups)) {
    return { userRef: fromLocals.userRef, groups: fromLocals.groups };
  }
  const userHeader = req.header("x-portal-user") ?? "user:default/lead-sam";
  const groupHeader = req.header("x-portal-groups") ?? "tech-leads,security-approvers";
  return {
    userRef: userHeader.startsWith("user:") ? userHeader : `user:default/${userHeader}`,
    groups: groupHeader.split(",").map((g) => g.trim()).filter(Boolean),
  };
}

export function createAutonomyRouter(service: AutonomyService): Router {
  const router = express.Router();
  router.use(express.json());

  router.get("/entities", async (_req, res) => {
    const items = await service.listPolicies();
    res.json({ items });
  });

  router.get("/entities/:kind/:namespace/:name", async (req, res) => {
    const entityRef = `${req.params.kind}:${req.params.namespace}/${req.params.name}`.toLowerCase();
    const policy =
      (await service.getPolicy(entityRef)) ??
      (await service.upsertDefault({ entityRef }));
    res.json(policy);
  });

  router.put("/entities/:kind/:namespace/:name", async (req, res) => {
    const parsed = UpdateAutonomySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    const identity = getIdentity(req, res);
    const entityRef = `${req.params.kind}:${req.params.namespace}/${req.params.name}`.toLowerCase();

    try {
      const updated = await service.updatePolicy({
        entityRef,
        mode: parsed.data.mode,
        riskTier: parsed.data.riskTier,
        maxDailyAiCostUsd: parsed.data.maxDailyAiCostUsd,
        actor: identity.userRef,
        groups: identity.groups,
        reason: parsed.data.reason,
      });
      res.json(updated);
    } catch (err) {
      const status =
        typeof (err as { statusCode?: number }).statusCode === "number"
          ? (err as { statusCode: number }).statusCode
          : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  router.post("/evaluate", async (req, res) => {
    const parsed = EvaluateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const verdict = await service.evaluate(parsed.data);
    res.json(verdict);
  });

  router.get("/audit", async (req, res) => {
    const entityRef = typeof req.query.entityRef === "string" ? req.query.entityRef : undefined;
    const items = await service.getAuditLog(entityRef);
    res.json({ items });
  });

  return router;
}

export function createBackstageAutonomyPlugin(service: AutonomyService) {
  return createBackendPlugin({
    pluginId: "autonomy",
    register(env) {
      env.registerInit({
        deps: {
          httpRouter: coreServices.httpRouter,
          logger: coreServices.logger,
        },
        async init({ httpRouter, logger }) {
          logger.info("Registering Backstage autonomy-backend plugin router");
          httpRouter.use(createAutonomyRouter(service));
        },
      });
    },
  });
}

import express, { Router } from "express";
import { createBackendPlugin, coreServices } from "@backstage/backend-plugin-api";
import { z } from "zod";
import { DoraMetricsService } from "./service";

const DeploymentSchema = z.object({
  entityRef: z.string().min(3),
  cloud: z.enum(["aws", "azure", "gcp"]),
  provider: z.enum(["aws-codepipeline", "azure-pipelines", "gcp-cloudbuild"]),
  pipelineId: z.string().min(1),
  commitSha: z.string().min(4),
  env: z.enum(["dev", "stage", "prod"]),
  status: z.enum(["succeeded", "failed"]),
  leadTimeSeconds: z.number().int().nonnegative(),
  deployCostUsd: z.number().nonnegative().optional(),
  deployedAt: z.string().optional(),
});

const IncidentSchema = z.object({
  entityRef: z.string().min(3),
  severity: z.enum(["sev1", "sev2", "sev3"]),
  title: z.string().min(3),
  openedAt: z.string().min(10),
  resolvedAt: z.string().nullable().optional(),
  causeDeploymentId: z.string().nullable().optional(),
});

export function createDoraMetricsRouter(service: DoraMetricsService): Router {
  const router = express.Router();
  router.use(express.json());

  router.get("/summary", async (req, res) => {
    const entityRef = typeof req.query.entityRef === "string" ? req.query.entityRef : undefined;
    const windowDays =
      typeof req.query.windowDays === "string" ? Number(req.query.windowDays) : 30;
    const summary = await service.getSummary({
      entityRef,
      windowDays: Number.isFinite(windowDays) && windowDays > 0 ? windowDays : 30,
    });
    res.json(summary);
  });

  router.post("/deployments", async (req, res) => {
    const parsed = DeploymentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const created = await service.recordDeployment(parsed.data);
    res.status(201).json(created);
  });

  router.post("/incidents", async (req, res) => {
    const parsed = IncidentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const created = await service.recordIncident(parsed.data);
    res.status(201).json(created);
  });

  return router;
}

export function createBackstageDoraMetricsPlugin(service: DoraMetricsService) {
  return createBackendPlugin({
    pluginId: "dora-metrics",
    register(env) {
      env.registerInit({
        deps: {
          httpRouter: coreServices.httpRouter,
          logger: coreServices.logger,
        },
        async init({ httpRouter, logger }) {
          logger.info("Registering Backstage dora-metrics-backend plugin router");
          httpRouter.use(createDoraMetricsRouter(service));
        },
      });
    },
  });
}

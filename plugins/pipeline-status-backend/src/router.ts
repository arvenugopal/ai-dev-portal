import express, { Router } from "express";
import { createBackendPlugin, coreServices } from "@backstage/backend-plugin-api";
import { z } from "zod";
import { PipelineStatusService } from "./service";

const RecordRunSchema = z.object({
  entityRef: z.string().min(3),
  cloud: z.enum(["aws", "azure", "gcp"]),
  provider: z.enum(["aws-codepipeline", "azure-pipelines", "gcp-cloudbuild"]),
  pipelineId: z.string().min(1),
  runNumber: z.number().int().positive(),
  status: z.enum(["succeeded", "in_progress", "waiting_approval", "failed"]),
  deployTarget: z.string().min(1),
  stages: z.array(
    z.object({
      name: z.string().min(1),
      status: z.enum(["succeeded", "running", "waiting_approval", "failed"]),
    }),
  ),
  sastFindings: z.number().int().nonnegative(),
  vulnCritical: z.number().int().nonnegative(),
  vulnHigh: z.number().int().nonnegative(),
  iacFailed: z.number().int().nonnegative(),
  sbomUri: z.string().min(1),
  cosignVerified: z.boolean(),
});

export function createPipelineStatusRouter(service: PipelineStatusService): Router {
  const router = express.Router();
  router.use(express.json());

  router.get("/entities/:kind/:namespace/:name", async (req, res) => {
    const entityRef = `${req.params.kind}:${req.params.namespace}/${req.params.name}`.toLowerCase();
    const runs = await service.getRunsForEntity(entityRef);
    res.json({ entityRef, runs });
  });

  router.post("/runs", async (req, res) => {
    const parsed = RecordRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const created = await service.recordRun(parsed.data);
    res.status(201).json(created);
  });

  return router;
}

export function createBackstagePipelineStatusPlugin(service: PipelineStatusService) {
  return createBackendPlugin({
    pluginId: "pipeline-status",
    register(env) {
      env.registerInit({
        deps: {
          httpRouter: coreServices.httpRouter,
          logger: coreServices.logger,
        },
        async init({ httpRouter, logger }) {
          logger.info("Registering Backstage pipeline-status-backend plugin router");
          httpRouter.use(createPipelineStatusRouter(service));
        },
      });
    },
  });
}

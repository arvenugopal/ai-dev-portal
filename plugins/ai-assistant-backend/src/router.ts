import express, { Request, Response, Router } from "express";
import { createBackendPlugin, coreServices } from "@backstage/backend-plugin-api";
import { z } from "zod";
import { AiAssistantService } from "./service";

const InvokeActionSchema = z.object({
  entityRef: z.string().min(3),
  actionType: z.enum([
    "explain",
    "write-tests",
    "review-pr",
    "draft-runbook",
    "summarize-incident",
  ]),
  inputContext: z.string().max(4000).optional(),
});

const FeedbackSchema = z.object({
  accepted: z.boolean(),
});

function resolveActor(req: Request, res: Response): string {
  const fromLocals = res.locals.portalIdentity as { userRef?: string } | undefined;
  if (fromLocals?.userRef) {
    return fromLocals.userRef;
  }
  const hdr = req.header("x-portal-user") ?? "user:default/dev-alex";
  return hdr.startsWith("user:") ? hdr : `user:default/${hdr}`;
}

export function createAiAssistantRouter(service: AiAssistantService): Router {
  const router = express.Router();
  router.use(express.json());

  router.post("/actions", async (req, res) => {
    const parsed = InvokeActionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }

    try {
      const result = await service.invokeAction({
        entityRef: parsed.data.entityRef,
        actionType: parsed.data.actionType,
        inputContext: parsed.data.inputContext,
        actor: resolveActor(req, res),
      });
      res.status(201).json(result);
    } catch (err) {
      const status =
        typeof (err as { statusCode?: number }).statusCode === "number"
          ? (err as { statusCode: number }).statusCode
          : 500;
      res.status(status).json({ error: (err as Error).message });
    }
  });

  router.post("/actions/:actionId/feedback", async (req, res) => {
    const parsed = FeedbackSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const updated = await service.recordFeedback(req.params.actionId, parsed.data.accepted);
    if (!updated) {
      res.status(404).json({ error: "AI action log not found" });
      return;
    }
    res.json(updated);
  });

  router.get("/history", async (req, res) => {
    const entityRef = typeof req.query.entityRef === "string" ? req.query.entityRef : undefined;
    const items = await service.getHistory(entityRef);
    res.json({ items });
  });

  return router;
}

export function createBackstageAiAssistantPlugin(service: AiAssistantService) {
  return createBackendPlugin({
    pluginId: "ai-assistant",
    register(env) {
      env.registerInit({
        deps: {
          httpRouter: coreServices.httpRouter,
          logger: coreServices.logger,
        },
        async init({ httpRouter, logger }) {
          logger.info("Registering Backstage ai-assistant-backend plugin router");
          httpRouter.use(createAiAssistantRouter(service));
        },
      });
    },
  });
}

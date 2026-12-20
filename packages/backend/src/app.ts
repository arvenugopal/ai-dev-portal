import fs from "node:fs";
import path from "node:path";
import cors from "cors";
import express, { Express } from "express";
import helmet from "helmet";
import { z } from "zod";
import {
  AiAssistantService,
  createAiAssistantRouter,
  createBackstageAiAssistantPlugin,
} from "@ai-dev-portal/plugin-ai-assistant-backend";
import {
  AutonomyService,
  createAutonomyRouter,
  createBackstageAutonomyPlugin,
} from "@ai-dev-portal/plugin-autonomy-backend";
import { createCostCardRouter } from "@ai-dev-portal/plugin-cost-card";
import {
  DoraMetricsService,
  createBackstageDoraMetricsPlugin,
  createDoraMetricsRouter,
} from "@ai-dev-portal/plugin-dora-metrics-backend";
import {
  PipelineStatusService,
  createBackstagePipelineStatusPlugin,
  createPipelineStatusRouter,
} from "@ai-dev-portal/plugin-pipeline-status-backend";
import { attachIdentityMiddleware, listConfiguredOidcProviders } from "./auth/oidc";
import { PortalPermissionPolicy } from "./permissions/policy";
import { resolveRepoRoot, seedPortalCatalogAndTelemetry } from "./services/catalogLoader";
import { ScaffolderService } from "./services/scaffolderService";
import { createPortalDatabase, type DatabaseClient } from "./storage/database";

const CreateServiceSchema = z.object({
  name: z
    .string()
    .min(3)
    .max(48)
    .regex(/^[a-z0-9-]+$/i),
  description: z.string().min(3).max(240).default("Golden-path microservice"),
  template: z.enum(["python-fastapi", "java-spring", "node-express"]),
  cloud: z.enum(["aws", "azure", "gcp"]),
  awsDeployTarget: z.enum(["eks-helm", "ecs-codedeploy"]).optional(),
  owner: z.string().min(2).default("platform-team"),
  costCenter: z.string().min(2).default("cc-platform-001"),
  sloTarget: z.string().optional(),
  autonomyMode: z.enum(["CRAWL", "WALK", "RUN"]).optional(),
  riskTier: z.enum(["low", "medium", "critical"]).optional(),
});

export interface PortalRuntime {
  app: Express;
  db: DatabaseClient;
  autonomy: AutonomyService;
  aiAssistant: AiAssistantService;
  dora: DoraMetricsService;
  pipelineStatus: PipelineStatusService;
  scaffolder: ScaffolderService;
  permissionPolicy: PortalPermissionPolicy;
  backstagePlugins: ReturnType<typeof createBackstageAutonomyPlugin>[];
  close: () => Promise<void>;
}

export async function createPortalApp(options?: {
  sqlitePath?: string;
  renderHtml?: () => string;
}): Promise<PortalRuntime> {
  const db = await createPortalDatabase({
    mode: process.env.STORAGE_MODE === "postgres" ? "postgres" : "sqlite",
    sqlitePath: options?.sqlitePath ?? process.env.SQLITE_DB_PATH ?? ":memory:",
  });

  const autonomy = new AutonomyService(db);
  const dora = new DoraMetricsService(db);
  const pipelineStatus = new PipelineStatusService(db);
  const aiAssistant = new AiAssistantService(db, autonomy, {
    providerMode: process.env.AI_PROVIDER_MODE === "live" ? "live" : "mock",
    baseUrl: process.env.LITELLM_BASE_URL ?? "http://localhost:4000",
    apiKey: process.env.LITELLM_API_KEY,
    defaultModel: "portal-default",
    codeReviewModel: "portal-code-review",
    fastModel: "portal-fast",
  });
  const repoRoot = resolveRepoRoot();
  const scaffolder = new ScaffolderService(db, autonomy, dora, pipelineStatus, repoRoot);
  const permissionPolicy = new PortalPermissionPolicy();

  await seedPortalCatalogAndTelemetry({
    db,
    autonomy,
    dora,
    pipelineStatus,
    repoRoot,
  });

  const app = express();
  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );
  app.use(cors());
  app.use(express.json());
  app.use(attachIdentityMiddleware);

  app.get("/healthz", (_req, res) => {
    res.json({
      status: "ok",
      service: "ai-dev-portal",
      aiProviderMode: process.env.AI_PROVIDER_MODE === "live" ? "live" : "mock",
      oidcProviders: listConfiguredOidcProviders(),
    });
  });

  app.get("/api/auth/me", (_req, res) => {
    res.json({
      identity: res.locals.portalIdentity,
      oidcProviders: listConfiguredOidcProviders(),
    });
  });

  app.post("/api/permissions/check", (req, res) => {
    const permissionName = String(req.body?.permission ?? "");
    const identity = res.locals.portalIdentity as { groups?: string[] };
    const decision = permissionPolicy.evaluateForGroups(permissionName, {
      groups: (identity?.groups ?? []) as never[],
    });
    res.json(decision);
  });

  app.get("/api/catalog/entities", async (req, res) => {
    const cloudFilter = typeof req.query.cloud === "string" ? req.query.cloud : undefined;
    const rows = cloudFilter
      ? await db.all(
          `SELECT * FROM catalog_services WHERE cloud = ? ORDER BY name ASC`,
          [cloudFilter],
        )
      : await db.all(`SELECT * FROM catalog_services ORDER BY name ASC`);
    res.json({ items: rows });
  });

  app.get("/api/catalog/entities/:kind/:namespace/:name", async (req, res) => {
    const entityRef = `${req.params.kind}:${req.params.namespace}/${req.params.name}`.toLowerCase();
    const row = await db.get(`SELECT * FROM catalog_services WHERE entity_ref = ?`, [
      entityRef,
    ]);
    if (!row) {
      res.status(404).json({ error: `Catalog entity ${entityRef} not found` });
      return;
    }
    res.json(row);
  });

  app.get("/api/scaffolder/templates", (_req, res) => {
    res.json({ items: scaffolder.listTemplates() });
  });

  app.post("/api/scaffolder/tasks", async (req, res) => {
    const parsed = CreateServiceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.flatten() });
      return;
    }
    const created = await scaffolder.createService(parsed.data);
    res.status(201).json(created);
  });

  app.get("/api/techdocs/list", (_req, res) => {
    const docsList: Array<{ id: string; title: string; path: string }> = [
      { id: "architecture", title: "Architecture Overview", path: "docs/ARCHITECTURE.md" },
      {
        id: "adr-001",
        title: "ADR-001: Backstage New Backend System",
        path: "docs/adr/ADR-001-backstage-new-backend-system.md",
      },
      {
        id: "adr-002",
        title: "ADR-002: DORA Metrics Source of Truth",
        path: "docs/adr/ADR-002-metrics-source-of-truth.md",
      },
      {
        id: "adr-003",
        title: "ADR-003: LiteLLM Model Gateway",
        path: "docs/adr/ADR-003-litellm-model-gateway.md",
      },
    ];
    res.json({ items: docsList });
  });

  app.get("/api/techdocs/doc", (req, res) => {
    const rel = String(req.query.path ?? "docs/ARCHITECTURE.md");
    const safeTarget = path.resolve(repoRoot, rel);
    if (!safeTarget.startsWith(repoRoot) || !fs.existsSync(safeTarget)) {
      res.status(404).json({ error: "Document not found" });
      return;
    }
    res.json({ path: rel, markdown: fs.readFileSync(safeTarget, "utf8") });
  });

  app.use("/api/autonomy", createAutonomyRouter(autonomy));
  app.use("/api/ai-assistant", createAiAssistantRouter(aiAssistant));
  app.use("/api/dora", createDoraMetricsRouter(dora));
  app.use("/api/pipeline-status", createPipelineStatusRouter(pipelineStatus));
  app.use("/api/cost-card", createCostCardRouter());

  if (options?.renderHtml) {
    app.get("/", (_req, res) => {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(options.renderHtml!());
    });
  }

  const backstagePlugins = [
    createBackstageAutonomyPlugin(autonomy),
    createBackstageAiAssistantPlugin(aiAssistant),
    createBackstageDoraMetricsPlugin(dora),
    createBackstagePipelineStatusPlugin(pipelineStatus),
  ];

  return {
    app,
    db,
    autonomy,
    aiAssistant,
    dora,
    pipelineStatus,
    scaffolder,
    permissionPolicy,
    backstagePlugins,
    close: async () => {
      await db.close();
    },
  };
}

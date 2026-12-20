import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import type { AutonomyMode, AutonomyService, RiskTier } from "@ai-dev-portal/plugin-autonomy-backend";
import type { DoraMetricsService } from "@ai-dev-portal/plugin-dora-metrics-backend";
import type { PipelineStatusService } from "@ai-dev-portal/plugin-pipeline-status-backend";
import type { DatabaseClient } from "../storage/database";

export interface CatalogComponentSummary {
  entityRef: string;
  name: string;
  description: string;
  owner: string;
  system: string;
  cloud: "aws" | "azure" | "gcp";
  costCenter: string;
  pipelineProvider: "aws-codepipeline" | "azure-pipelines" | "gcp-cloudbuild";
  pipelineId: string;
  sloTarget: string;
  autonomyMode: AutonomyMode;
  riskTier: RiskTier;
  repoUrl: string;
}

interface RawYamlComponent {
  kind?: string;
  metadata?: {
    name?: string;
    description?: string;
    annotations?: Record<string, string>;
  };
  spec?: {
    owner?: string;
    system?: string;
  };
}

export function resolveRepoRoot(): string {
  const cwd = process.cwd();
  if (fs.existsSync(path.join(cwd, "catalog/all.yaml"))) {
    return cwd;
  }
  const fromSrc = path.resolve(__dirname, "../../../../");
  if (fs.existsSync(path.join(fromSrc, "catalog/all.yaml"))) {
    return fromSrc;
  }
  return cwd;
}

export function loadCatalogComponentsFromDisk(repoRoot = resolveRepoRoot()): CatalogComponentSummary[] {
  const compDir = path.join(repoRoot, "catalog/components");
  if (!fs.existsSync(compDir)) {
    return [];
  }

  const items: CatalogComponentSummary[] = [];
  for (const file of fs.readdirSync(compDir).sort()) {
    if (!file.endsWith(".yaml") && !file.endsWith(".yml")) {
      continue;
    }
    const raw = fs.readFileSync(path.join(compDir, file), "utf8");
    const parsed = yaml.load(raw) as RawYamlComponent | undefined;
    if (!parsed || parsed.kind !== "Component" || !parsed.metadata?.name) {
      continue;
    }
    const annotations = parsed.metadata.annotations ?? {};
    const cloud = (annotations["cloud-control-plane.io/cloud"] ?? "aws") as "aws" | "azure" | "gcp";
    const provider = (annotations["ai-dev-portal.io/pipeline-provider"] ??
      (cloud === "aws"
        ? "aws-codepipeline"
        : cloud === "azure"
          ? "azure-pipelines"
          : "gcp-cloudbuild")) as "aws-codepipeline" | "azure-pipelines" | "gcp-cloudbuild";
    const mode = (annotations["ai-dev-portal.io/autonomy-mode"] ?? "WALK") as AutonomyMode;
    const riskTier = (annotations["ai-dev-portal.io/risk-tier"] ?? "medium") as RiskTier;
    const name = parsed.metadata.name;

    items.push({
      entityRef: `component:default/${name}`.toLowerCase(),
      name,
      description: parsed.metadata.description ?? `${name} microservice`,
      owner: parsed.spec?.owner ?? "platform-team",
      system: parsed.spec?.system ?? "ai-dev-portal",
      cloud,
      costCenter: annotations["cloud-control-plane.io/cost-center"] ?? "cc-shared-001",
      pipelineProvider: provider,
      pipelineId: annotations["ai-dev-portal.io/pipeline-id"] ?? `${name}-pipeline`,
      sloTarget: annotations["ai-dev-portal.io/slo-target"] ?? "99.9%",
      autonomyMode: mode,
      riskTier,
      repoUrl: `https://github.com/sample-org/${name}`,
    });
  }
  return items;
}

export async function seedPortalCatalogAndTelemetry(deps: {
  db: DatabaseClient;
  autonomy: AutonomyService;
  dora: DoraMetricsService;
  pipelineStatus: PipelineStatusService;
  repoRoot?: string;
}): Promise<void> {
  const existing = await deps.db.get<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM catalog_services`,
  );
  if (Number(existing?.cnt ?? 0) > 0) {
    return;
  }

  const components = loadCatalogComponentsFromDisk(deps.repoRoot);
  const now = new Date().toISOString();

  for (const comp of components) {
    await deps.db.run(
      `INSERT INTO catalog_services (
         entity_ref, name, description, owner, system_name, cloud, cost_center,
         pipeline_provider, pipeline_id, slo_target, autonomy_mode, risk_tier, repo_url, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        comp.entityRef,
        comp.name,
        comp.description,
        comp.owner,
        comp.system,
        comp.cloud,
        comp.costCenter,
        comp.pipelineProvider,
        comp.pipelineId,
        comp.sloTarget,
        comp.autonomyMode,
        comp.riskTier,
        comp.repoUrl,
        now,
      ],
    );

    await deps.autonomy.upsertDefault({
      entityRef: comp.entityRef,
      mode: comp.autonomyMode,
      riskTier: comp.riskTier,
      actor: "system:catalog-loader",
    });

    await deps.dora.recordDeployment({
      entityRef: comp.entityRef,
      cloud: comp.cloud,
      provider: comp.pipelineProvider,
      pipelineId: comp.pipelineId,
      commitSha: "init001",
      env: "prod",
      status: "succeeded",
      leadTimeSeconds: comp.cloud === "gcp" ? 2100 : comp.cloud === "aws" ? 2700 : 3300,
      deployCostUsd: 0.32,
      deployedAt: now,
    });

    const target =
      comp.cloud === "aws"
        ? "eks-helm (CodeBuild deploy stage)"
        : comp.cloud === "azure"
          ? "aks-helm (Environments dev/stage/prod)"
          : "gke-prod (Cloud Deploy requireApproval=true)";

    await deps.pipelineStatus.recordRun({
      entityRef: comp.entityRef,
      cloud: comp.cloud,
      provider: comp.pipelineProvider,
      pipelineId: comp.pipelineId,
      runNumber: 12,
      status: comp.cloud === "gcp" ? "waiting_approval" : "succeeded",
      deployTarget: target,
      stages: [
        { name: "Build, Test & Semgrep SAST", status: "succeeded" },
        { name: "Trivy/OSV & Checkov IaC Scan", status: "succeeded" },
        { name: "Image Scan, SBOM & Cosign", status: "succeeded" },
        {
          name: comp.cloud === "gcp" ? "Prod Approval (Cloud Deploy)" : "Deploy Target",
          status: comp.cloud === "gcp" ? "waiting_approval" : "succeeded",
        },
      ],
      sastFindings: 0,
      vulnCritical: 0,
      vulnHigh: 0,
      iacFailed: 0,
      sbomUri: `artifact://${comp.cloud}/${comp.name}/sbom-12.spdx.json`,
      cosignVerified: true,
      recordedAt: now,
    });
  }
}

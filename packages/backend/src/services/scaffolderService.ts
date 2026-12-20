import fs from "node:fs";
import path from "node:path";
import nunjucks from "nunjucks";
import yaml from "js-yaml";
import type { AutonomyMode, AutonomyService, RiskTier } from "@ai-dev-portal/plugin-autonomy-backend";
import type { DoraMetricsService } from "@ai-dev-portal/plugin-dora-metrics-backend";
import type { PipelineStatusService } from "@ai-dev-portal/plugin-pipeline-status-backend";
import type { DatabaseClient } from "../storage/database";
import { resolveRepoRoot } from "./catalogLoader";

export interface GoldenPathTemplateInfo {
  id: "python-fastapi" | "java-spring" | "node-express";
  title: string;
  description: string;
  clouds: Array<"aws" | "azure" | "gcp">;
  securityScanners: string[];
}

export interface CreateServiceInput {
  name: string;
  description: string;
  template: "python-fastapi" | "java-spring" | "node-express";
  cloud: "aws" | "azure" | "gcp";
  awsDeployTarget?: "eks-helm" | "ecs-codedeploy";
  owner: string;
  costCenter: string;
  sloTarget?: string;
  autonomyMode?: AutonomyMode;
  riskTier?: RiskTier;
}

export interface RenderedTemplateFile {
  path: string;
  content: string;
}

export interface ScaffoldedServiceResult {
  entityRef: string;
  name: string;
  template: string;
  cloud: "aws" | "azure" | "gcp";
  pipelineProvider: "aws-codepipeline" | "azure-pipelines" | "gcp-cloudbuild";
  deployTarget: string;
  repositoryUrl: string;
  renderedFiles: RenderedTemplateFile[];
}

const DEFAULT_TEMPLATES: GoldenPathTemplateInfo[] = [
  {
    id: "python-fastapi",
    title: "Python FastAPI Microservice",
    description:
      "FastAPI API + pytest + Dockerfile + Helm chart + Terraform + AWS/Azure/GCP native pipeline",
    clouds: ["aws", "azure", "gcp"],
    securityScanners: ["semgrep", "trivy-fs", "checkov", "trivy-image", "sbom", "cosign"],
  },
  {
    id: "java-spring",
    title: "Java Spring Boot Service",
    description:
      "Spring Boot 3 + Maven + JUnit 5 + Dockerfile + Helm chart + Terraform + multi-cloud native CI/CD",
    clouds: ["aws", "azure", "gcp"],
    securityScanners: ["semgrep", "osv-scanner", "checkov", "trivy-image", "sbom", "cosign"],
  },
  {
    id: "node-express",
    title: "Node.js TypeScript Express Service",
    description:
      "Express TypeScript + Jest + Dockerfile + Helm chart + Terraform + multi-cloud native CI/CD",
    clouds: ["aws", "azure", "gcp"],
    securityScanners: ["semgrep", "trivy-fs", "checkov", "trivy-image", "sbom", "cosign"],
  },
];

function collectFilesRecursively(baseDir: string, currentDir = baseDir): string[] {
  if (!fs.existsSync(currentDir)) {
    return [];
  }
  const files: string[] = [];
  for (const entry of fs.readdirSync(currentDir, { withFileTypes: true })) {
    const abs = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursively(baseDir, abs));
    } else {
      files.push(path.relative(baseDir, abs));
    }
  }
  return files.sort();
}

export class ScaffolderService {
  private readonly repoRoot: string;

  constructor(
    private readonly db: DatabaseClient,
    private readonly autonomy: AutonomyService,
    private readonly dora: DoraMetricsService,
    private readonly pipelineStatus: PipelineStatusService,
    repoRoot?: string,
  ) {
    this.repoRoot = repoRoot ?? resolveRepoRoot();
  }

  listTemplates(): GoldenPathTemplateInfo[] {
    const loaded: GoldenPathTemplateInfo[] = [];
    for (const def of DEFAULT_TEMPLATES) {
      const tplPath = path.join(this.repoRoot, "templates", def.id, "template.yaml");
      if (fs.existsSync(tplPath)) {
        const doc = yaml.load(fs.readFileSync(tplPath, "utf8")) as {
          metadata?: { title?: string; description?: string };
        };
        loaded.push({
          ...def,
          title: doc.metadata?.title ?? def.title,
          description: doc.metadata?.description ?? def.description,
        });
      } else {
        loaded.push(def);
      }
    }
    return loaded;
  }

  renderTemplateSkeleton(input: CreateServiceInput): RenderedTemplateFile[] {
    const skeletonRoot = path.join(this.repoRoot, "templates", input.template, "skeleton");
    const env = new nunjucks.Environment(null, { autoescape: false });
    const ctx = {
      values: {
        name: input.name,
        description: input.description,
        cloud: input.cloud,
        awsDeployTarget: input.awsDeployTarget ?? "eks-helm",
        owner: input.owner,
        costCenter: input.costCenter,
        sloTarget: input.sloTarget ?? "99.9%",
        autonomyMode: input.autonomyMode ?? "WALK",
        riskTier: input.riskTier ?? "medium",
      },
    };

    const rendered: RenderedTemplateFile[] = [];
    const commonDirs = ["app", "chart", "infra"];
    for (const sub of commonDirs) {
      const dirPath = path.join(skeletonRoot, sub);
      for (const rel of collectFilesRecursively(dirPath)) {
        const raw = fs.readFileSync(path.join(dirPath, rel), "utf8");
        rendered.push({
          path: `${sub}/${rel}`,
          content: env.renderString(raw, ctx),
        });
      }
    }

    const rootCatalogTpl = path.join(skeletonRoot, "catalog-info.yaml");
    if (fs.existsSync(rootCatalogTpl)) {
      rendered.push({
        path: "catalog-info.yaml",
        content: env.renderString(fs.readFileSync(rootCatalogTpl, "utf8"), ctx),
      });
    }

    const cloudDir = path.join(skeletonRoot, input.cloud);
    for (const rel of collectFilesRecursively(cloudDir)) {
      const raw = fs.readFileSync(path.join(cloudDir, rel), "utf8");
      rendered.push({
        path: `${input.cloud}/${rel}`,
        content: env.renderString(raw, ctx),
      });
    }

    if (rendered.length === 0) {
      const pipelineFile =
        input.cloud === "aws"
          ? "aws/buildspec.yml"
          : input.cloud === "azure"
            ? "azure/azure-pipelines.yml"
            : "gcp/cloudbuild.yaml";
      rendered.push(
        {
          path: "catalog-info.yaml",
          content: `apiVersion: backstage.io/v1alpha1\nkind: Component\nmetadata:\n  name: ${input.name}\nspec:\n  owner: ${input.owner}\n`,
        },
        {
          path: pipelineFile,
          content: `# Native ${input.cloud.toUpperCase()} pipeline for ${input.name}\n`,
        },
      );
    }

    return rendered;
  }

  async createService(input: CreateServiceInput): Promise<ScaffoldedServiceResult> {
    const cleanName = input.name.toLowerCase().replace(/[^a-z0-9-]/g, "-");
    const entityRef = `component:default/${cleanName}`;
    const pipelineProvider =
      input.cloud === "aws"
        ? "aws-codepipeline"
        : input.cloud === "azure"
          ? "azure-pipelines"
          : "gcp-cloudbuild";
    const deployTarget =
      input.cloud === "aws"
        ? input.awsDeployTarget === "ecs-codedeploy"
          ? "ecs-codedeploy-bluegreen"
          : "eks-helm (CodeBuild deploy stage)"
        : input.cloud === "azure"
          ? "aks-helm (Environments dev/stage/prod)"
          : "gke-prod (Cloud Deploy requireApproval=true)";
    const pipelineId = `${cleanName}-${input.cloud}-pipeline`;
    const repoUrl = `https://github.com/sample-org/${cleanName}`;
    const mode = input.autonomyMode ?? "WALK";
    const riskTier = input.riskTier ?? "medium";
    const now = new Date().toISOString();

    await this.db.run(
      `INSERT OR REPLACE INTO catalog_services (
         entity_ref, name, description, owner, system_name, cloud, cost_center,
         pipeline_provider, pipeline_id, slo_target, autonomy_mode, risk_tier, repo_url, created_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entityRef,
        cleanName,
        input.description,
        input.owner,
        "digital-platform",
        input.cloud,
        input.costCenter,
        pipelineProvider,
        pipelineId,
        input.sloTarget ?? "99.9%",
        mode,
        riskTier,
        repoUrl,
        now,
      ],
    );

    const existingPolicy = await this.autonomy.getPolicy(entityRef);
    if (!existingPolicy) {
      await this.autonomy.upsertDefault({
        entityRef,
        mode,
        riskTier,
        actor: "scaffolder:golden-path",
      });
    }

    await this.dora.recordDeployment({
      entityRef,
      cloud: input.cloud,
      provider: pipelineProvider,
      pipelineId,
      commitSha: "init01",
      env: "dev",
      status: "succeeded",
      leadTimeSeconds: 900,
      deployCostUsd: 0.25,
      deployedAt: now,
    });

    await this.pipelineStatus.recordRun({
      entityRef,
      cloud: input.cloud,
      provider: pipelineProvider,
      pipelineId,
      runNumber: 1,
      status: input.cloud === "gcp" ? "waiting_approval" : "succeeded",
      deployTarget,
      stages: [
        { name: "Build, Test & Semgrep SAST", status: "succeeded" },
        { name: "Trivy/OSV & Checkov IaC", status: "succeeded" },
        { name: "Image Scan, SBOM & Cosign", status: "succeeded" },
        {
          name: `Deploy ${deployTarget}`,
          status: input.cloud === "gcp" ? "waiting_approval" : "succeeded",
        },
      ],
      sastFindings: 0,
      vulnCritical: 0,
      vulnHigh: 0,
      iacFailed: 0,
      sbomUri: `artifact://${input.cloud}/${cleanName}/sbom-1.spdx.json`,
      cosignVerified: true,
      recordedAt: now,
    });

    const renderedFiles = this.renderTemplateSkeleton({
      ...input,
      name: cleanName,
    });

    return {
      entityRef,
      name: cleanName,
      template: input.template,
      cloud: input.cloud,
      pipelineProvider,
      deployTarget,
      repositoryUrl: repoUrl,
      renderedFiles,
    };
  }
}

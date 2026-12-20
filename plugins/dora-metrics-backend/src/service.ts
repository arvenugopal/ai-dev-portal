import crypto from "node:crypto";
import type { SqlExecutor } from "@ai-dev-portal/plugin-autonomy-backend";

export type CloudName = "aws" | "azure" | "gcp";
export type CiProviderName = "aws-codepipeline" | "azure-pipelines" | "gcp-cloudbuild";

export interface DeploymentEventInput {
  entityRef: string;
  cloud: CloudName;
  provider: CiProviderName;
  pipelineId: string;
  commitSha: string;
  env: "dev" | "stage" | "prod";
  status: "succeeded" | "failed";
  leadTimeSeconds: number;
  deployCostUsd?: number;
  deployedAt?: string;
}

export interface IncidentInput {
  entityRef: string;
  severity: "sev1" | "sev2" | "sev3";
  title: string;
  openedAt: string;
  resolvedAt?: string | null;
  causeDeploymentId?: string | null;
}

export interface DoraSummary {
  entityRef: string | null;
  windowDays: number;
  totalDeployments: number;
  successfulDeployments: number;
  failedDeployments: number;
  deploymentFrequencyPerWeek: number;
  leadTimeHours: number;
  changeFailureRatePercent: number;
  mttrHours: number;
  incidentCount: number;
  aiSuggestionsRated: number;
  aiAcceptanceRatePercent: number;
  totalAiAndDeployCostUsd: number;
  costPerSuccessfulChangeUsd: number;
  byCloud: Record<CloudName, { count: number; avgLeadTimeHours: number }>;
}

interface RawDeploymentRow {
  id: string;
  entity_ref: string;
  cloud: CloudName;
  provider: CiProviderName;
  pipeline_id: string;
  commit_sha: string;
  env: string;
  status: "succeeded" | "failed";
  lead_time_seconds: number;
  deploy_cost_usd: number;
  deployed_at: string;
}

interface RawIncidentRow {
  id: string;
  entity_ref: string;
  severity: string;
  title: string;
  opened_at: string;
  resolved_at: string | null;
  cause_deployment_id: string | null;
}

export function normalizeAwsCodePipelineExecution(payload: {
  entityRef: string;
  pipelineName: string;
  executionId: string;
  commitSha: string;
  env?: "dev" | "stage" | "prod";
  status: "Succeeded" | "Failed";
  durationSeconds: number;
}): DeploymentEventInput {
  return {
    entityRef: payload.entityRef.toLowerCase(),
    cloud: "aws",
    provider: "aws-codepipeline",
    pipelineId: `${payload.pipelineName}:${payload.executionId}`,
    commitSha: payload.commitSha,
    env: payload.env ?? "prod",
    status: payload.status === "Succeeded" ? "succeeded" : "failed",
    leadTimeSeconds: payload.durationSeconds,
    deployCostUsd: 0.35,
  };
}

export function normalizeAzurePipelineRun(payload: {
  entityRef: string;
  definitionName: string;
  runId: string;
  commitSha: string;
  env?: "dev" | "stage" | "prod";
  result: "succeeded" | "failed" | "partiallySucceeded";
  durationSeconds: number;
}): DeploymentEventInput {
  return {
    entityRef: payload.entityRef.toLowerCase(),
    cloud: "azure",
    provider: "azure-pipelines",
    pipelineId: `${payload.definitionName}:${payload.runId}`,
    commitSha: payload.commitSha,
    env: payload.env ?? "prod",
    status: payload.result === "succeeded" ? "succeeded" : "failed",
    leadTimeSeconds: payload.durationSeconds,
    deployCostUsd: 0.3,
  };
}

export function normalizeGcpCloudDeployRollout(payload: {
  entityRef: string;
  deliveryPipeline: string;
  rolloutId: string;
  commitSha: string;
  targetId: "dev" | "stage" | "prod";
  state: "SUCCEEDED" | "FAILED";
  leadTimeSeconds: number;
}): DeploymentEventInput {
  return {
    entityRef: payload.entityRef.toLowerCase(),
    cloud: "gcp",
    provider: "gcp-cloudbuild",
    pipelineId: `${payload.deliveryPipeline}:${payload.rolloutId}`,
    commitSha: payload.commitSha,
    env: payload.targetId,
    status: payload.state === "SUCCEEDED" ? "succeeded" : "failed",
    leadTimeSeconds: payload.leadTimeSeconds,
    deployCostUsd: 0.28,
  };
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
}

export class DoraMetricsService {
  constructor(private readonly db: SqlExecutor) {}

  async recordDeployment(input: DeploymentEventInput): Promise<{ id: string } & DeploymentEventInput> {
    const id = crypto.randomUUID();
    const deployedAt = input.deployedAt ?? new Date().toISOString();
    const deployCostUsd = input.deployCostUsd ?? 0.3;
    const entityRef = input.entityRef.toLowerCase();

    await this.db.run(
      `INSERT INTO dora_deployments (
         id, entity_ref, cloud, provider, pipeline_id, commit_sha,
         env, status, lead_time_seconds, deploy_cost_usd, deployed_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        entityRef,
        input.cloud,
        input.provider,
        input.pipelineId,
        input.commitSha,
        input.env,
        input.status,
        input.leadTimeSeconds,
        deployCostUsd,
        deployedAt,
      ],
    );

    return { id, ...input, entityRef, deployCostUsd, deployedAt };
  }

  async recordIncident(input: IncidentInput): Promise<{ id: string } & IncidentInput> {
    const id = crypto.randomUUID();
    const entityRef = input.entityRef.toLowerCase();
    await this.db.run(
      `INSERT INTO dora_incidents (id, entity_ref, severity, title, opened_at, resolved_at, cause_deployment_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        entityRef,
        input.severity,
        input.title,
        input.openedAt,
        input.resolvedAt ?? null,
        input.causeDeploymentId ?? null,
      ],
    );
    return { id, ...input, entityRef };
  }

  async getSummary(options?: { entityRef?: string; windowDays?: number }): Promise<DoraSummary> {
    const windowDays = options?.windowDays ?? 30;
    const entityRef = options?.entityRef ? options.entityRef.toLowerCase() : null;
    const cutoff = new Date(Date.now() - windowDays * 86400 * 1000).toISOString();

    const deployments = entityRef
      ? await this.db.all<RawDeploymentRow>(
          `SELECT * FROM dora_deployments WHERE entity_ref = ? AND deployed_at >= ?`,
          [entityRef, cutoff],
        )
      : await this.db.all<RawDeploymentRow>(
          `SELECT * FROM dora_deployments WHERE deployed_at >= ?`,
          [cutoff],
        );

    const incidents = entityRef
      ? await this.db.all<RawIncidentRow>(
          `SELECT * FROM dora_incidents WHERE entity_ref = ? AND opened_at >= ?`,
          [entityRef, cutoff],
        )
      : await this.db.all<RawIncidentRow>(
          `SELECT * FROM dora_incidents WHERE opened_at >= ?`,
          [cutoff],
        );

    const aiStats = entityRef
      ? await this.db.get<{ rated: number; accepted_cnt: number; ai_cost: number }>(
          `SELECT
             SUM(CASE WHEN accepted IS NOT NULL THEN 1 ELSE 0 END) AS rated,
             SUM(CASE WHEN accepted = 1 THEN 1 ELSE 0 END) AS accepted_cnt,
             COALESCE(SUM(cost_usd), 0) AS ai_cost
           FROM ai_action_logs WHERE entity_ref = ? AND created_at >= ?`,
          [entityRef, cutoff],
        )
      : await this.db.get<{ rated: number; accepted_cnt: number; ai_cost: number }>(
          `SELECT
             SUM(CASE WHEN accepted IS NOT NULL THEN 1 ELSE 0 END) AS rated,
             SUM(CASE WHEN accepted = 1 THEN 1 ELSE 0 END) AS accepted_cnt,
             COALESCE(SUM(cost_usd), 0) AS ai_cost
           FROM ai_action_logs WHERE created_at >= ?`,
          [cutoff],
        );

    const totalDeployments = deployments.length;
    const successfulDeployments = deployments.filter((d) => d.status === "succeeded").length;
    const failedDeployments = totalDeployments - successfulDeployments;

    const failedDeploymentIds = new Set(
      deployments.filter((d) => d.status === "failed").map((d) => d.id),
    );
    for (const inc of incidents) {
      if (inc.cause_deployment_id) {
        failedDeploymentIds.add(inc.cause_deployment_id);
      }
    }

    const changeFailureRatePercent =
      totalDeployments > 0
        ? Number(((failedDeploymentIds.size / totalDeployments) * 100).toFixed(2))
        : 0;

    const leadTimeHours = Number(
      (median(deployments.map((d) => Number(d.lead_time_seconds))) / 3600).toFixed(2),
    );

    const resolutionHours = incidents
      .filter((i) => Boolean(i.resolved_at))
      .map((i) => {
        const diffMs =
          new Date(i.resolved_at as string).getTime() - new Date(i.opened_at).getTime();
        return Math.max(0, diffMs / 3600000);
      });
    const mttrHours =
      resolutionHours.length > 0
        ? Number(
            (
              resolutionHours.reduce((sum, h) => sum + h, 0) / resolutionHours.length
            ).toFixed(2),
          )
        : 0;

    const weeks = Math.max(1, windowDays / 7);
    const deploymentFrequencyPerWeek = Number((totalDeployments / weeks).toFixed(2));

    const aiRated = Number(aiStats?.rated ?? 0);
    const aiAccepted = Number(aiStats?.accepted_cnt ?? 0);
    const aiAcceptanceRatePercent =
      aiRated > 0 ? Number(((aiAccepted / aiRated) * 100).toFixed(2)) : 0;

    const deployCostTotal = deployments.reduce(
      (sum, d) => sum + Number(d.deploy_cost_usd),
      0,
    );
    const totalAiAndDeployCostUsd = Number(
      (deployCostTotal + Number(aiStats?.ai_cost ?? 0)).toFixed(4),
    );
    const costPerSuccessfulChangeUsd =
      successfulDeployments > 0
        ? Number((totalAiAndDeployCostUsd / successfulDeployments).toFixed(4))
        : 0;

    const byCloud: Record<CloudName, { count: number; avgLeadTimeHours: number }> = {
      aws: { count: 0, avgLeadTimeHours: 0 },
      azure: { count: 0, avgLeadTimeHours: 0 },
      gcp: { count: 0, avgLeadTimeHours: 0 },
    };
    for (const cloud of ["aws", "azure", "gcp"] as CloudName[]) {
      const subset = deployments.filter((d) => d.cloud === cloud);
      byCloud[cloud] = {
        count: subset.length,
        avgLeadTimeHours:
          subset.length > 0
            ? Number(
                (
                  subset.reduce((acc, d) => acc + Number(d.lead_time_seconds), 0) /
                  subset.length /
                  3600
                ).toFixed(2),
              )
            : 0,
      };
    }

    return {
      entityRef,
      windowDays,
      totalDeployments,
      successfulDeployments,
      failedDeployments,
      deploymentFrequencyPerWeek,
      leadTimeHours,
      changeFailureRatePercent,
      mttrHours,
      incidentCount: incidents.length,
      aiSuggestionsRated: aiRated,
      aiAcceptanceRatePercent,
      totalAiAndDeployCostUsd,
      costPerSuccessfulChangeUsd,
      byCloud,
    };
  }
}

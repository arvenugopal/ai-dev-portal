import crypto from "node:crypto";
import type { SqlExecutor } from "@ai-dev-portal/plugin-autonomy-backend";

export type PipelineProvider = "aws-codepipeline" | "azure-pipelines" | "gcp-cloudbuild";

export interface PipelineStageState {
  name: string;
  status: "succeeded" | "running" | "waiting_approval" | "failed";
}

export interface PipelineRunRecord {
  id: string;
  entityRef: string;
  cloud: "aws" | "azure" | "gcp";
  provider: PipelineProvider;
  pipelineId: string;
  runNumber: number;
  status: "succeeded" | "in_progress" | "waiting_approval" | "failed";
  deployTarget: string;
  stages: PipelineStageState[];
  security: {
    sastFindings: number;
    vulnCritical: number;
    vulnHigh: number;
    iacFailed: number;
    sbomUri: string;
    cosignVerified: boolean;
    gatePassed: boolean;
  };
  recordedAt: string;
}

interface RawScanRow {
  id: string;
  entity_ref: string;
  cloud: "aws" | "azure" | "gcp";
  provider: PipelineProvider;
  pipeline_id: string;
  run_number: number;
  status: "succeeded" | "in_progress" | "waiting_approval" | "failed";
  deploy_target: string;
  stages_json: string;
  sast_findings: number;
  vuln_critical: number;
  vuln_high: number;
  iac_failed: number;
  sbom_uri: string;
  cosign_verified: number;
  recorded_at: string;
}

function computeSecurityGatePassed(sec: {
  sastFindings: number;
  vulnCritical: number;
  iacFailed: number;
  cosignVerified: boolean;
}): boolean {
  return (
    sec.sastFindings === 0 &&
    sec.vulnCritical === 0 &&
    sec.iacFailed === 0 &&
    sec.cosignVerified
  );
}

export class PipelineStatusService {
  constructor(private readonly db: SqlExecutor) {}

  async recordRun(input: {
    entityRef: string;
    cloud: "aws" | "azure" | "gcp";
    provider: PipelineProvider;
    pipelineId: string;
    runNumber: number;
    status: "succeeded" | "in_progress" | "waiting_approval" | "failed";
    deployTarget: string;
    stages: PipelineStageState[];
    sastFindings: number;
    vulnCritical: number;
    vulnHigh: number;
    iacFailed: number;
    sbomUri: string;
    cosignVerified: boolean;
    recordedAt?: string;
  }): Promise<PipelineRunRecord> {
    const id = crypto.randomUUID();
    const entityRef = input.entityRef.toLowerCase();
    const recordedAt = input.recordedAt ?? new Date().toISOString();

    await this.db.run(
      `INSERT INTO pipeline_scan_results (
         id, entity_ref, cloud, provider, pipeline_id, run_number, status,
         deploy_target, stages_json, sast_findings, vuln_critical, vuln_high,
         iac_failed, sbom_uri, cosign_verified, recorded_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        entityRef,
        input.cloud,
        input.provider,
        input.pipelineId,
        input.runNumber,
        input.status,
        input.deployTarget,
        JSON.stringify(input.stages),
        input.sastFindings,
        input.vulnCritical,
        input.vulnHigh,
        input.iacFailed,
        input.sbomUri,
        input.cosignVerified ? 1 : 0,
        recordedAt,
      ],
    );

    return {
      id,
      entityRef,
      cloud: input.cloud,
      provider: input.provider,
      pipelineId: input.pipelineId,
      runNumber: input.runNumber,
      status: input.status,
      deployTarget: input.deployTarget,
      stages: input.stages,
      security: {
        sastFindings: input.sastFindings,
        vulnCritical: input.vulnCritical,
        vulnHigh: input.vulnHigh,
        iacFailed: input.iacFailed,
        sbomUri: input.sbomUri,
        cosignVerified: input.cosignVerified,
        gatePassed: computeSecurityGatePassed(input),
      },
      recordedAt,
    };
  }

  async getRunsForEntity(entityRef: string): Promise<PipelineRunRecord[]> {
    const rows = await this.db.all<RawScanRow>(
      `SELECT * FROM pipeline_scan_results
       WHERE entity_ref = ?
       ORDER BY recorded_at DESC`,
      [entityRef.toLowerCase()],
    );

    return rows.map((row) => {
      const cosignVerified = Boolean(row.cosign_verified);
      return {
        id: row.id,
        entityRef: row.entity_ref,
        cloud: row.cloud,
        provider: row.provider,
        pipelineId: row.pipeline_id,
        runNumber: Number(row.run_number),
        status: row.status,
        deployTarget: row.deploy_target,
        stages: JSON.parse(row.stages_json) as PipelineStageState[],
        security: {
          sastFindings: Number(row.sast_findings),
          vulnCritical: Number(row.vuln_critical),
          vulnHigh: Number(row.vuln_high),
          iacFailed: Number(row.iac_failed),
          sbomUri: row.sbom_uri,
          cosignVerified,
          gatePassed: computeSecurityGatePassed({
            sastFindings: Number(row.sast_findings),
            vulnCritical: Number(row.vuln_critical),
            iacFailed: Number(row.iac_failed),
            cosignVerified,
          }),
        },
        recordedAt: row.recorded_at,
      };
    });
  }
}

import crypto from "node:crypto";

export type AutonomyMode = "CRAWL" | "WALK" | "RUN";
export type RiskTier = "low" | "medium" | "critical";
export type EvaluationDecision = "allow" | "needs_approval" | "deny";

export interface SqlExecutor {
  run(sql: string, params?: unknown[]): Promise<void>;
  get<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  all<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>;
}

export interface AutonomyPolicyRecord {
  entityRef: string;
  mode: AutonomyMode;
  riskTier: RiskTier;
  maxDailyAiCostUsd: number;
  updatedBy: string;
  updatedAt: string;
}

export interface AutonomyAuditRecord {
  id: string;
  entityRef: string;
  previousMode: AutonomyMode;
  newMode: AutonomyMode;
  riskTier: RiskTier;
  actor: string;
  reason: string;
  createdAt: string;
}

export interface EvaluateRequest {
  entityRef: string;
  action: string;
  environment?: "sandbox" | "dev" | "stage" | "prod";
  isReadOnly?: boolean;
}

export interface EvaluateResult {
  entityRef: string;
  mode: AutonomyMode;
  riskTier: RiskTier;
  decision: EvaluationDecision;
  requiresHumanApproval: boolean;
  requiredRole: string | null;
  reason: string;
}

interface RawPolicyRow {
  entity_ref: string;
  mode: AutonomyMode;
  risk_tier: RiskTier;
  max_daily_ai_cost_usd: number;
  updated_by: string;
  updated_at: string;
}

interface RawAuditRow {
  id: string;
  entity_ref: string;
  previous_mode: AutonomyMode;
  new_mode: AutonomyMode;
  risk_tier: RiskTier;
  actor: string;
  reason: string;
  created_at: string;
}

function mapPolicy(row: RawPolicyRow): AutonomyPolicyRecord {
  return {
    entityRef: row.entity_ref,
    mode: row.mode,
    riskTier: row.risk_tier,
    maxDailyAiCostUsd: Number(row.max_daily_ai_cost_usd),
    updatedBy: row.updated_by,
    updatedAt: row.updated_at,
  };
}

export function evaluateAutonomyPolicy(
  policy: AutonomyPolicyRecord,
  req: EvaluateRequest,
): EvaluateResult {
  const env = req.environment ?? "dev";
  const readOnly = Boolean(req.isReadOnly);

  if (readOnly) {
    return {
      entityRef: policy.entityRef,
      mode: policy.mode,
      riskTier: policy.riskTier,
      decision: "allow",
      requiresHumanApproval: false,
      requiredRole: null,
      reason: `Read-only operation '${req.action}' allowed under ${policy.mode}`,
    };
  }

  if (policy.riskTier === "critical" || env === "prod") {
    if (policy.mode === "CRAWL") {
      return {
        entityRef: policy.entityRef,
        mode: policy.mode,
        riskTier: policy.riskTier,
        decision: "deny",
        requiresHumanApproval: true,
        requiredRole: "security-approvers",
        reason: "Write actions in CRAWL mode on critical/prod targets are denied",
      };
    }
    return {
      entityRef: policy.entityRef,
      mode: policy.mode,
      riskTier: policy.riskTier,
      decision: "needs_approval",
      requiresHumanApproval: true,
      requiredRole: "security-approvers",
      reason: `Critical/prod actions always require human security-approvers authorization`,
    };
  }

  if (policy.mode === "CRAWL") {
    return {
      entityRef: policy.entityRef,
      mode: policy.mode,
      riskTier: policy.riskTier,
      decision: "needs_approval",
      requiresHumanApproval: true,
      requiredRole: "developers",
      reason: "CRAWL mode suggests changes only; developer must review and apply",
    };
  }

  if (policy.mode === "WALK") {
    if (env === "sandbox" && policy.riskTier === "low") {
      return {
        entityRef: policy.entityRef,
        mode: policy.mode,
        riskTier: policy.riskTier,
        decision: "allow",
        requiresHumanApproval: false,
        requiredRole: null,
        reason: "Low-risk sandbox execution allowed in WALK mode",
      };
    }
    return {
      entityRef: policy.entityRef,
      mode: policy.mode,
      riskTier: policy.riskTier,
      decision: "needs_approval",
      requiresHumanApproval: true,
      requiredRole: "tech-leads",
      reason: "WALK mode drafts PR changes and requires human approval before merge",
    };
  }

  return {
    entityRef: policy.entityRef,
    mode: policy.mode,
    riskTier: policy.riskTier,
    decision: "allow",
    requiresHumanApproval: false,
    requiredRole: null,
    reason: `RUN mode permits validated non-prod action '${req.action}' within budget`,
  };
}

export class AutonomyService {
  constructor(private readonly db: SqlExecutor) {}

  async upsertDefault(input: {
    entityRef: string;
    mode?: AutonomyMode;
    riskTier?: RiskTier;
    maxDailyAiCostUsd?: number;
    actor?: string;
  }): Promise<AutonomyPolicyRecord> {
    const existing = await this.getPolicy(input.entityRef);
    if (existing) {
      return existing;
    }
    const now = new Date().toISOString();
    const record: AutonomyPolicyRecord = {
      entityRef: input.entityRef.toLowerCase(),
      mode: input.mode ?? "WALK",
      riskTier: input.riskTier ?? "medium",
      maxDailyAiCostUsd: input.maxDailyAiCostUsd ?? 15,
      updatedBy: input.actor ?? "system:catalog-sync",
      updatedAt: now,
    };
    await this.db.run(
      `INSERT INTO autonomy_policies (entity_ref, mode, risk_tier, max_daily_ai_cost_usd, updated_by, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        record.entityRef,
        record.mode,
        record.riskTier,
        record.maxDailyAiCostUsd,
        record.updatedBy,
        record.updatedAt,
      ],
    );
    return record;
  }

  async getPolicy(entityRef: string): Promise<AutonomyPolicyRecord | null> {
    const row = await this.db.get<RawPolicyRow>(
      `SELECT entity_ref, mode, risk_tier, max_daily_ai_cost_usd, updated_by, updated_at
       FROM autonomy_policies WHERE entity_ref = ?`,
      [entityRef.toLowerCase()],
    );
    return row ? mapPolicy(row) : null;
  }

  async listPolicies(): Promise<AutonomyPolicyRecord[]> {
    const rows = await this.db.all<RawPolicyRow>(
      `SELECT entity_ref, mode, risk_tier, max_daily_ai_cost_usd, updated_by, updated_at
       FROM autonomy_policies ORDER BY entity_ref ASC`,
    );
    return rows.map(mapPolicy);
  }

  async updatePolicy(input: {
    entityRef: string;
    mode: AutonomyMode;
    riskTier: RiskTier;
    maxDailyAiCostUsd?: number;
    actor: string;
    groups: string[];
    reason: string;
  }): Promise<AutonomyPolicyRecord> {
    const normalizedRef = input.entityRef.toLowerCase();
    const canModify =
      input.groups.includes("tech-leads") ||
      input.groups.includes("platform-team") ||
      input.groups.includes("security-approvers");
    if (!canModify) {
      throw Object.assign(
        new Error(
          "Forbidden: updating autonomy mode requires tech-leads, platform-team, or security-approvers role",
        ),
        { statusCode: 403 },
      );
    }

    if (
      input.riskTier === "critical" &&
      input.mode !== "CRAWL" &&
      !input.groups.includes("security-approvers")
    ) {
      throw Object.assign(
        new Error(
          "Forbidden: elevating critical risk-tier component beyond CRAWL requires security-approvers",
        ),
        { statusCode: 403 },
      );
    }

    const existing = await this.getPolicy(normalizedRef);
    const previousMode: AutonomyMode = existing?.mode ?? "CRAWL";
    const now = new Date().toISOString();
    const budget = input.maxDailyAiCostUsd ?? existing?.maxDailyAiCostUsd ?? 15;

    if (existing) {
      await this.db.run(
        `UPDATE autonomy_policies
         SET mode = ?, risk_tier = ?, max_daily_ai_cost_usd = ?, updated_by = ?, updated_at = ?
         WHERE entity_ref = ?`,
        [input.mode, input.riskTier, budget, input.actor, now, normalizedRef],
      );
    } else {
      await this.db.run(
        `INSERT INTO autonomy_policies (entity_ref, mode, risk_tier, max_daily_ai_cost_usd, updated_by, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [normalizedRef, input.mode, input.riskTier, budget, input.actor, now],
      );
    }

    await this.db.run(
      `INSERT INTO autonomy_audit_log (id, entity_ref, previous_mode, new_mode, risk_tier, actor, reason, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        normalizedRef,
        previousMode,
        input.mode,
        input.riskTier,
        input.actor,
        input.reason,
        now,
      ],
    );

    return {
      entityRef: normalizedRef,
      mode: input.mode,
      riskTier: input.riskTier,
      maxDailyAiCostUsd: budget,
      updatedBy: input.actor,
      updatedAt: now,
    };
  }

  async getAuditLog(entityRef?: string): Promise<AutonomyAuditRecord[]> {
    const rows = entityRef
      ? await this.db.all<RawAuditRow>(
          `SELECT id, entity_ref, previous_mode, new_mode, risk_tier, actor, reason, created_at
           FROM autonomy_audit_log WHERE entity_ref = ? ORDER BY created_at DESC`,
          [entityRef.toLowerCase()],
        )
      : await this.db.all<RawAuditRow>(
          `SELECT id, entity_ref, previous_mode, new_mode, risk_tier, actor, reason, created_at
           FROM autonomy_audit_log ORDER BY created_at DESC`,
        );

    return rows.map((row) => ({
      id: row.id,
      entityRef: row.entity_ref,
      previousMode: row.previous_mode,
      newMode: row.new_mode,
      riskTier: row.risk_tier,
      actor: row.actor,
      reason: row.reason,
      createdAt: row.created_at,
    }));
  }

  async evaluate(req: EvaluateRequest): Promise<EvaluateResult> {
    const policy =
      (await this.getPolicy(req.entityRef)) ??
      (await this.upsertDefault({ entityRef: req.entityRef }));
    return evaluateAutonomyPolicy(policy, req);
  }
}

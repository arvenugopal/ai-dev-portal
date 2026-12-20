import crypto from "node:crypto";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import type { AutonomyService, SqlExecutor } from "@ai-dev-portal/plugin-autonomy-backend";

export type AiActionType =
  | "explain"
  | "write-tests"
  | "review-pr"
  | "draft-runbook"
  | "summarize-incident";

export interface AiActionRequest {
  entityRef: string;
  actionType: AiActionType;
  actor: string;
  inputContext?: string;
}

export interface AiActionRecord {
  id: string;
  entityRef: string;
  actionType: AiActionType;
  actor: string;
  model: string;
  promptHash: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
  summary: string;
  generatedContent: string;
  accepted: boolean | null;
  policyMode: string;
  requiresHumanApproval: boolean;
  createdAt: string;
}

export interface LiteLlmOptions {
  providerMode: "mock" | "live";
  baseUrl: string;
  apiKey?: string;
  defaultModel: string;
  codeReviewModel: string;
  fastModel: string;
}

interface RawAiRow {
  id: string;
  entity_ref: string;
  action_type: AiActionType;
  actor: string;
  model: string;
  prompt_hash: string;
  prompt_tokens: number;
  completion_tokens: number;
  cost_usd: number;
  summary: string;
  generated_content: string;
  accepted: number | null;
  created_at: string;
}

function selectModelAlias(actionType: AiActionType, options: LiteLlmOptions): string {
  if (actionType === "review-pr" || actionType === "write-tests") {
    return options.codeReviewModel;
  }
  if (actionType === "explain") {
    return options.fastModel;
  }
  return options.defaultModel;
}

function buildPrompt(req: AiActionRequest): string {
  const ctx = req.inputContext?.trim() || "Standard service repository snapshot";
  return `Entity: ${req.entityRef}\nAction: ${req.actionType}\nContext: ${ctx}`;
}

function generateMockCompletion(req: AiActionRequest): {
  summary: string;
  content: string;
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
} {
  const name = req.entityRef.split("/").pop() ?? req.entityRef;
  switch (req.actionType) {
    case "explain":
      return {
        summary: `Architecture overview generated for ${name}`,
        content: [
          `Service ${name} runs behind OIDC authentication, exposes OpenAPI health and domain endpoints,`,
          `publishes OpenTelemetry traces, and enforces SAST, dependency, IaC, and container signing gates`,
          `through its cloud-native CI/CD delivery pipeline.`,
        ].join(" "),
        promptTokens: 210,
        completionTokens: 145,
        costUsd: 0.0042,
      };
    case "write-tests":
      return {
        summary: `Synthesized unit and auth boundary test cases for ${name}`,
        content: [
          `describe("${name} HTTP boundary checks", () => {`,
          `  test("rejects unauthenticated requests with 401", async () => { /* assert 401 */ });`,
          `  test("returns health readiness 200 OK", async () => { /* assert 200 */ });`,
          `});`,
        ].join("\n"),
        promptTokens: 340,
        completionTokens: 220,
        costUsd: 0.0078,
      };
    case "review-pr":
      return {
        summary: `PR security & reliability review completed for ${name}`,
        content: [
          `Review findings for ${name}:`,
          `1. Verify database migrations execute idempotently before pod rollout.`,
          `2. Ensure new endpoint validates JWT audience & issuer claims.`,
          `3. Confirm no hardcoded secrets exist; Checkov and Semgrep checks required.`,
        ].join("\n"),
        promptTokens: 420,
        completionTokens: 185,
        costUsd: 0.0086,
      };
    case "draft-runbook":
      return {
        summary: `Operational runbook drafted for ${name}`,
        content: [
          `# Runbook: ${name}`,
          `1. Check pipeline & security gate status in Backstage Pipeline Card.`,
          `2. Inspect 5xx error spike and DB connection pool telemetry.`,
          `3. Roll back using the cloud-native pipeline manual promotion history.`,
        ].join("\n"),
        promptTokens: 290,
        completionTokens: 210,
        costUsd: 0.0064,
      };
    case "summarize-incident":
      return {
        summary: `Latest incident timeline and mitigation summary for ${name}`,
        content: [
          `Root-cause signal for ${name}: Elevated P99 latency observed following connection pool saturation.`,
          `Mitigation: Scaled deployment replicas and tightened database query timeout; change failure rate logged.`,
        ].join("\n"),
        promptTokens: 260,
        completionTokens: 160,
        costUsd: 0.0051,
      };
  }
}

export class AiAssistantService {
  private readonly tracer = trace.getTracer("ai-assistant-backend");

  constructor(
    private readonly db: SqlExecutor,
    private readonly autonomy: AutonomyService,
    private readonly options: LiteLlmOptions,
  ) {}

  async getDailySpendUsd(entityRef: string): Promise<number> {
    const todayPrefix = new Date().toISOString().slice(0, 10);
    const row = await this.db.get<{ total: number | null }>(
      `SELECT COALESCE(SUM(cost_usd), 0) AS total
       FROM ai_action_logs
       WHERE entity_ref = ? AND created_at LIKE ?`,
      [entityRef.toLowerCase(), `${todayPrefix}%`],
    );
    return Number(row?.total ?? 0);
  }

  async invokeAction(req: AiActionRequest): Promise<AiActionRecord> {
    const normalizedRef = req.entityRef.toLowerCase();
    return this.tracer.startActiveSpan(`ai.assistant.${req.actionType}`, async (span) => {
      try {
        const policy =
          (await this.autonomy.getPolicy(normalizedRef)) ??
          (await this.autonomy.upsertDefault({ entityRef: normalizedRef }));

        const spendToday = await this.getDailySpendUsd(normalizedRef);
        if (spendToday >= policy.maxDailyAiCostUsd) {
          throw Object.assign(
            new Error(
              `Daily AI cost cap ($${policy.maxDailyAiCostUsd.toFixed(2)}) reached for ${normalizedRef}`,
            ),
            { statusCode: 429 },
          );
        }

        const evalDecision = await this.autonomy.evaluate({
          entityRef: normalizedRef,
          action: req.actionType,
          environment: "dev",
          isReadOnly: req.actionType === "explain" || req.actionType === "summarize-incident",
        });

        const model = selectModelAlias(req.actionType, this.options);
        const prompt = buildPrompt(req);
        const promptHash = crypto.createHash("sha256").update(prompt).digest("hex").slice(0, 16);

        let result = generateMockCompletion(req);
        if (this.options.providerMode === "live") {
          const response = await fetch(
            `${this.options.baseUrl.replace(/\/$/, "")}/chat/completions`,
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                ...(this.options.apiKey ? { Authorization: `Bearer ${this.options.apiKey}` } : {}),
              },
              body: JSON.stringify({
                model,
                messages: [
                  {
                    role: "system",
                    content:
                      "You are an enterprise software architecture assistant. Be concise and accurate.",
                  },
                  { role: "user", content: prompt },
                ],
              }),
            },
          );
          if (!response.ok) {
            throw new Error(`LiteLLM gateway returned HTTP ${response.status}`);
          }
          const payload = (await response.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
            usage?: { prompt_tokens?: number; completion_tokens?: number };
          };
          const content = payload.choices?.[0]?.message?.content ?? result.content;
          const promptTokens = payload.usage?.prompt_tokens ?? result.promptTokens;
          const completionTokens = payload.usage?.completion_tokens ?? result.completionTokens;
          const costUsd = Number(((promptTokens + completionTokens) * 0.000015).toFixed(4));
          result = {
            summary: `${req.actionType} completed for ${normalizedRef}`,
            content,
            promptTokens,
            completionTokens,
            costUsd,
          };
        }

        const record: AiActionRecord = {
          id: crypto.randomUUID(),
          entityRef: normalizedRef,
          actionType: req.actionType,
          actor: req.actor,
          model,
          promptHash,
          promptTokens: result.promptTokens,
          completionTokens: result.completionTokens,
          costUsd: result.costUsd,
          summary: result.summary,
          generatedContent: result.content,
          accepted: null,
          policyMode: policy.mode,
          requiresHumanApproval: evalDecision.requiresHumanApproval,
          createdAt: new Date().toISOString(),
        };

        await this.db.run(
          `INSERT INTO ai_action_logs (
             id, entity_ref, action_type, actor, model, prompt_hash,
             prompt_tokens, completion_tokens, cost_usd, summary,
             generated_content, accepted, created_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            record.id,
            record.entityRef,
            record.actionType,
            record.actor,
            record.model,
            record.promptHash,
            record.promptTokens,
            record.completionTokens,
            record.costUsd,
            record.summary,
            record.generatedContent,
            null,
            record.createdAt,
          ],
        );

        span.setAttributes({
          "ai.entity_ref": record.entityRef,
          "ai.model": record.model,
          "ai.tokens": record.promptTokens + record.completionTokens,
          "ai.cost_usd": record.costUsd,
        });
        span.setStatus({ code: SpanStatusCode.OK });
        return record;
      } catch (err) {
        span.setStatus({ code: SpanStatusCode.ERROR, message: (err as Error).message });
        throw err;
      } finally {
        span.end();
      }
    });
  }

  async recordFeedback(actionId: string, accepted: boolean): Promise<AiActionRecord | null> {
    const existing = await this.db.get<RawAiRow>(
      `SELECT * FROM ai_action_logs WHERE id = ?`,
      [actionId],
    );
    if (!existing) {
      return null;
    }
    await this.db.run(`UPDATE ai_action_logs SET accepted = ? WHERE id = ?`, [
      accepted ? 1 : 0,
      actionId,
    ]);
    return {
      id: existing.id,
      entityRef: existing.entity_ref,
      actionType: existing.action_type,
      actor: existing.actor,
      model: existing.model,
      promptHash: existing.prompt_hash,
      promptTokens: Number(existing.prompt_tokens),
      completionTokens: Number(existing.completion_tokens),
      costUsd: Number(existing.cost_usd),
      summary: existing.summary,
      generatedContent: existing.generated_content,
      accepted,
      policyMode: "WALK",
      requiresHumanApproval: true,
      createdAt: existing.created_at,
    };
  }

  async getHistory(entityRef?: string): Promise<AiActionRecord[]> {
    const rows = entityRef
      ? await this.db.all<RawAiRow>(
          `SELECT * FROM ai_action_logs WHERE entity_ref = ? ORDER BY created_at DESC`,
          [entityRef.toLowerCase()],
        )
      : await this.db.all<RawAiRow>(
          `SELECT * FROM ai_action_logs ORDER BY created_at DESC`,
        );

    return rows.map((row) => ({
      id: row.id,
      entityRef: row.entity_ref,
      actionType: row.action_type,
      actor: row.actor,
      model: row.model,
      promptHash: row.prompt_hash,
      promptTokens: Number(row.prompt_tokens),
      completionTokens: Number(row.completion_tokens),
      costUsd: Number(row.cost_usd),
      summary: row.summary,
      generatedContent: row.generated_content,
      accepted: row.accepted === null ? null : Boolean(row.accepted),
      policyMode: "WALK",
      requiresHumanApproval: true,
      createdAt: row.created_at,
    }));
  }
}

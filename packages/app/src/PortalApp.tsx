import React from "react";
import { AiAssistantPanel } from "@ai-dev-portal/plugin-ai-assistant";
import type { AiActionRecord } from "@ai-dev-portal/plugin-ai-assistant-backend";
import { AutonomyCard } from "@ai-dev-portal/plugin-autonomy";
import type { AutonomyPolicyRecord } from "@ai-dev-portal/plugin-autonomy-backend";
import { CostCard, type ServiceCostSummary } from "@ai-dev-portal/plugin-cost-card";
import { DoraMetricsCard } from "@ai-dev-portal/plugin-dora-metrics";
import type { DoraSummary } from "@ai-dev-portal/plugin-dora-metrics-backend";
import { PipelineStatusCard } from "@ai-dev-portal/plugin-pipeline-status";
import type { PipelineRunRecord } from "@ai-dev-portal/plugin-pipeline-status-backend";

export interface PortalEntityViewProps {
  entityRef: string;
  autonomy: AutonomyPolicyRecord;
  latestAiAction?: AiActionRecord | null;
  pipelineRuns: PipelineRunRecord[];
  cost: ServiceCostSummary;
  dora: DoraSummary;
}

export const PortalEntityView: React.FC<PortalEntityViewProps> = ({
  entityRef,
  autonomy,
  latestAiAction,
  pipelineRuns,
  cost,
  dora,
}) => {
  return (
    <main data-testid="portal-entity-view">
      <header>
        <h1>AI Developer Portal — {entityRef}</h1>
      </header>
      <div>
        <AutonomyCard
          entityRef={entityRef}
          mode={autonomy.mode}
          riskTier={autonomy.riskTier}
          maxDailyAiCostUsd={autonomy.maxDailyAiCostUsd}
          updatedBy={autonomy.updatedBy}
        />
        <AiAssistantPanel entityRef={entityRef} latestAction={latestAiAction} />
        <PipelineStatusCard entityRef={entityRef} runs={pipelineRuns} />
        <CostCard cost={cost} />
        <DoraMetricsCard summary={dora} />
      </div>
    </main>
  );
};

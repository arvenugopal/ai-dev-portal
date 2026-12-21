import React from "react";
import { AiAssistantPanel } from "../../../plugins/ai-assistant/src";
import type { AiActionRecord } from "../../../plugins/ai-assistant-backend/src";
import { AutonomyCard } from "../../../plugins/autonomy/src";
import type { AutonomyPolicyRecord } from "../../../plugins/autonomy-backend/src";
import { CostCard, type ServiceCostSummary } from "../../../plugins/cost-card/src";
import { DoraMetricsCard } from "../../../plugins/dora-metrics/src";
import type { DoraSummary } from "../../../plugins/dora-metrics-backend/src";
import { PipelineStatusCard } from "../../../plugins/pipeline-status/src";
import type { PipelineRunRecord } from "../../../plugins/pipeline-status-backend/src";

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

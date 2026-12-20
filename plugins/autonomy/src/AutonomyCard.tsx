import React from "react";
import type { AutonomyMode, RiskTier } from "@ai-dev-portal/plugin-autonomy-backend";

export interface AutonomyCardProps {
  entityRef: string;
  mode: AutonomyMode;
  riskTier: RiskTier;
  maxDailyAiCostUsd: number;
  updatedBy: string;
  onChangeMode?: (nextMode: AutonomyMode) => void;
}

export function describeAutonomyMode(mode: AutonomyMode, riskTier: RiskTier): string {
  const scopeNote =
    riskTier === "critical"
      ? "Critical tier: security-approvers sign-off required before any write or prod action."
      : `Risk tier: ${riskTier}.`;

  if (mode === "CRAWL") {
    return `CRAWL — Humans prompt; AI only suggests snippets and diagnostics. ${scopeNote}`;
  }
  if (mode === "WALK") {
    return `WALK — AI prepares PRs and tests; humans approve before merge. ${scopeNote}`;
  }
  return `RUN — Policy-governed non-prod execution within daily spend caps; prod gated. ${scopeNote}`;
}

export const AutonomyCard: React.FC<AutonomyCardProps> = ({
  entityRef,
  mode,
  riskTier,
  maxDailyAiCostUsd,
  updatedBy,
  onChangeMode,
}) => {
  const modes: AutonomyMode[] = ["CRAWL", "WALK", "RUN"];
  return (
    <section data-testid="autonomy-card" aria-label={`Autonomy policy for ${entityRef}`}>
      <header>
        <h3>AI Autonomy Policy</h3>
        <span data-testid="autonomy-mode-badge">{mode}</span>
        <span data-testid="autonomy-risk-badge">{riskTier}</span>
      </header>
      <p>{describeAutonomyMode(mode, riskTier)}</p>
      <p>
        Daily AI cap: ${maxDailyAiCostUsd.toFixed(2)} | Updated by {updatedBy}
      </p>
      <div>
        {modes.map((candidate) => (
          <button
            key={candidate}
            type="button"
            disabled={candidate === mode}
            onClick={() => onChangeMode?.(candidate)}
          >
            Set {candidate}
          </button>
        ))}
      </div>
    </section>
  );
};

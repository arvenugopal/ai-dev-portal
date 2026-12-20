import React from "react";
import type { ServiceCostSummary } from "./api";

export interface CostCardProps {
  cost: ServiceCostSummary;
}

export const CostCard: React.FC<CostCardProps> = ({ cost }) => {
  const budgetPct =
    cost.monthlyBudgetUsd > 0
      ? Math.round((cost.forecastMonthEndUsd / cost.monthlyBudgetUsd) * 100)
      : 0;
  return (
    <section data-testid="cost-card" aria-label={`Cloud cost for ${cost.entityName}`}>
      <header>
        <h3>Cloud Cost &amp; Compliance ({cost.cloud.toUpperCase()})</h3>
        <span>Source: {cost.source}</span>
      </header>
      <p>Cost Center: {cost.costCenter}</p>
      <p>
        MTD Spend: ${cost.mtdSpendUsd.toFixed(2)} | Forecast: ${cost.forecastMonthEndUsd.toFixed(2)}{" "}
        ({budgetPct}% of ${cost.monthlyBudgetUsd.toFixed(0)} budget)
      </p>
      <p>
        Idle Savings Opportunity: ${cost.potentialMonthlySavingsUsd.toFixed(2)}/mo | Tag &amp;
        Guardrail Compliance: {cost.compliancePercent}%
      </p>
    </section>
  );
};

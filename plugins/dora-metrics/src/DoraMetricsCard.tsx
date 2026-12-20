import React from "react";
import type { DoraSummary } from "@ai-dev-portal/plugin-dora-metrics-backend";

export interface DoraMetricsCardProps {
  summary: DoraSummary;
}

export const DoraMetricsCard: React.FC<DoraMetricsCardProps> = ({ summary }) => {
  return (
    <section data-testid="dora-metrics-card" aria-label="DORA and AI Metrics">
      <header>
        <h3>Delivery &amp; AI Value Metrics ({summary.windowDays}d)</h3>
      </header>
      <div>
        <div>Lead Time: {summary.leadTimeHours} hrs</div>
        <div>Deploy Frequency: {summary.deploymentFrequencyPerWeek}/wk</div>
        <div>Change Failure Rate: {summary.changeFailureRatePercent}%</div>
        <div>MTTR: {summary.mttrHours} hrs</div>
        <div>AI Acceptance Rate: {summary.aiAcceptanceRatePercent}%</div>
        <div>Cost / Successful Change: ${summary.costPerSuccessfulChangeUsd.toFixed(4)}</div>
      </div>
      <div>
        AWS deploys: {summary.byCloud.aws.count} | Azure deploys: {summary.byCloud.azure.count} | GCP
        deploys: {summary.byCloud.gcp.count}
      </div>
    </section>
  );
};

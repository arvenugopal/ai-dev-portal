import React from "react";
import type { PipelineRunRecord } from "@ai-dev-portal/plugin-pipeline-status-backend";

export interface PipelineStatusCardProps {
  entityRef: string;
  runs: PipelineRunRecord[];
}

export const PipelineStatusCard: React.FC<PipelineStatusCardProps> = ({
  entityRef,
  runs,
}) => {
  const latest = runs[0];
  return (
    <section data-testid="pipeline-status-card" aria-label={`Pipeline runs for ${entityRef}`}>
      <header>
        <h3>Native CI/CD &amp; Security Gates</h3>
      </header>
      {!latest ? (
        <p>No pipeline runs recorded yet.</p>
      ) : (
        <div>
          <p>
            Provider: {latest.provider} ({latest.cloud.toUpperCase()}) | Target:{" "}
            {latest.deployTarget} | Run #{latest.runNumber} ({latest.status})
          </p>
          <ul>
            {latest.stages.map((st) => (
              <li key={st.name}>
                {st.name}: {st.status}
              </li>
            ))}
          </ul>
          <div data-testid="security-scan-summary">
            Security Gate: {latest.security.gatePassed ? "PASSED" : "FAILED"} | SAST (Semgrep):{" "}
            {latest.security.sastFindings} | Critical CVEs: {latest.security.vulnCritical} | IaC
            (Checkov) failed: {latest.security.iacFailed} | Cosign:{" "}
            {latest.security.cosignVerified ? "signed" : "unsigned"}
          </div>
        </div>
      )}
    </section>
  );
};

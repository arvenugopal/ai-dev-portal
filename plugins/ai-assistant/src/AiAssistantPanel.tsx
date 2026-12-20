import React from "react";
import type { AiActionRecord, AiActionType } from "@ai-dev-portal/plugin-ai-assistant-backend";

export interface AiAssistantPanelProps {
  entityRef: string;
  latestAction?: AiActionRecord | null;
  onTrigger?: (action: AiActionType) => void;
}

export const AI_ACTION_LABELS: Record<AiActionType, string> = {
  explain: "Explain Service",
  "write-tests": "Write Unit Tests",
  "review-pr": "Review Pull Request",
  "draft-runbook": "Draft Runbook",
  "summarize-incident": "Summarize Latest Incident",
};

export const AiAssistantPanel: React.FC<AiAssistantPanelProps> = ({
  entityRef,
  latestAction,
  onTrigger,
}) => {
  const actions = Object.keys(AI_ACTION_LABELS) as AiActionType[];
  return (
    <section data-testid="ai-assistant-panel" aria-label={`AI Assistant for ${entityRef}`}>
      <header>
        <h3>AI Engineering Assistant</h3>
        <span>Gateway: LiteLLM</span>
      </header>
      <div>
        {actions.map((action) => (
          <button key={action} type="button" onClick={() => onTrigger?.(action)}>
            {AI_ACTION_LABELS[action]}
          </button>
        ))}
      </div>
      {latestAction ? (
        <article data-testid="ai-assistant-output">
          <strong>{latestAction.summary}</strong>
          <p>
            Model: {latestAction.model} | Cost: ${latestAction.costUsd.toFixed(4)}
          </p>
          <pre>{latestAction.generatedContent}</pre>
        </article>
      ) : (
        <p>Select an action to run a context-aware analysis.</p>
      )}
    </section>
  );
};

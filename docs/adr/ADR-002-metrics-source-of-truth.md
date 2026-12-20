# ADR-002: DORA & AI Metrics Source of Truth

- **Status:** Accepted
- **Date:** 2026-12-20
- **Decision Makers:** Platform & Engineering Leadership

## Context

Organizations often compute DORA metrics (Deployment Frequency, Lead Time for Changes, Change Failure Rate, Mean Time to Recovery) from Git tags or manual sprint surveys. Neither captures multi-cloud approval waits (manual gates in CodePipeline, Azure Environments, or Cloud Deploy `prod` targets), rollback status accurately, nor pairs AI assistant acceptance and model spend per delivered change.

## Decision

Persist a normalized operational event store in PostgreSQL (`dora_deployments` and `dora_incidents`) fed directly from:
1. **Native CI/CD Collectors:** Read-only APIs/webhooks from AWS CodePipeline V2, Azure Pipelines, and Google Cloud Build + Cloud Deploy.
2. **Incident Webhook:** Explicit `POST /api/dora/incidents` endpoint receiving production incident open/resolve events linked optionally to a `cause_deployment_id`.
3. **AI Action Feedback Store:** `ai_action_logs` joined by `entity_ref` and time window to compute AI suggestion acceptance rate and AI cost per successful change.

## Consequences

- **Positive:** Single auditable source of truth across AWS, Azure, and GCP; accurate end-to-end commit-to-production lead time including human approval queues.
- **Negative / Trade-offs:** Requires read-only Workload/Pod Identity permissions to each cloud's pipeline APIs in live environments; mitigated locally via deterministic fixture ingestion (`AI_PROVIDER_MODE=mock`).

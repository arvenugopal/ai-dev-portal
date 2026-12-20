# ADR-003: Standardize on LiteLLM as Model Gateway

- **Status:** Accepted
- **Date:** 2026-12-20
- **Decision Makers:** AI Platform & Security Architecture

## Context

`ai-dev-portal` offers component-scoped AI assistance (code explanation, unit test synthesis, PR review, runbook drafting, incident summarization) across AWS, Azure, and GCP deployments, and pairs with `agent-platform`. Embedding provider-specific SDKs (`@aws-sdk/client-bedrock-runtime`, `@anthropic-ai/sdk`, `openai`, `@google-cloud/vertexai`) directly inside Backstage plugins creates tight coupling, fragmented spend tracking, and brittle fallback handling.

## Decision

Route all LLM requests from `ai-assistant-backend` through **LiteLLM** (`gateway/litellm_config.yaml`) over an OpenAI-compatible HTTP contract:
- **Capability-based aliases:** `portal-fast`, `portal-code-review`, and `portal-default` map to hosted models (Amazon Bedrock, Anthropic, OpenAI) or local Ollama with automatic fallback chains.
- **Unified accounting:** LiteLLM returns token counts and model identifiers captured into `ai_action_logs`.
- **Offline CI/Demo mode:** When `AI_PROVIDER_MODE=mock`, `ai-assistant-backend` invokes its in-process deterministic responder conforming to the exact same payload contract so all Jest, Playwright, and Docker Compose checks run with zero cloud keys.

## Consequences

- **Positive:** One gateway shared conceptually and operationally with `agent-platform`, centralized budget caps, and zero vendor lock-in inside Backstage code.
- **Negative / Trade-offs:** Introduces an extra HTTP hop when calling remote LiteLLM instances; negligible relative to LLM token generation latency and covered by OpenTelemetry spans.

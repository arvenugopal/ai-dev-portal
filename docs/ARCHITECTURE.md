# Architecture — AI Developer Portal (`ai-dev-portal`)

> **Reference Build Notice:** `ai-dev-portal` is an open-source reference build intended for evaluation, demonstration, and platform bootstrapping with sample data. Validate identity provider configuration, network controls, and scanner policies before adopting in an organization.

---

## Product Statement

**What it is:** one portal where developers create, run and improve software on any cloud, with AI help at every step.

**Problem it solves:** developers lose time finding who owns what, copying old pipelines, waiting on reviews and setting up each cloud's CI/CD by hand; leaders can't see delivery speed or the value of AI tools.

**Who uses it:** developers (daily work), tech leads (reviews, quality), platform teams (golden paths), engineering leaders (metrics).

**What it does:**
- Lists every service with its owner, cloud, cost, health and pipeline in one catalog.
- Creates a new service in minutes with code, tests, infrastructure and the right native pipeline for AWS, Azure or GCP.
- Gives AI help on each service: explain the code, write tests, review pull requests, draft runbooks.
- Lets each team choose how much the AI may do on its own (crawl, walk, run) by risk level.
- Shows delivery metrics (lead time, deploy frequency, change failure rate, recovery time) plus AI acceptance rate and cost per change.
- Shows security scan results and pipeline status for every service.

**Outcomes to measure:** time to first deploy for a new service, lead time, change failure rate, review wait time, developer satisfaction.

**Out of scope:** running the AI agents themselves (that's the agent platform), managing cloud landing zones (that's the control plane).

---

## System Boundaries & Cross-Platform Integration

`ai-dev-portal` is one of three independent open-source repositories that compose the enterprise platform estate:

| Repository | Responsibility | Interface to `ai-dev-portal` |
|---|---|---|
| `cloud-control-plane` | Multi-cloud landing zones, Crossplane provisioning, FOCUS FinOps cost aggregation, OPA/Kyverno policy compliance, inventory & drift | `ai-dev-portal` reads live monthly cost, efficiency, and compliance summaries via the `cloud-control-plane` FinOps/Inventory API (falls back to deterministic sample fixtures when offline). |
| `ai-dev-portal` *(this repo)* | Backstage software catalog, golden-path scaffolder, interactive component AI assistant, autonomy tier registry, DORA & AI metrics, native pipeline/security visibility, TechDocs | Exposes the Autonomy Policy REST API for `agent-platform`, triggers native CI/CD, and provides developers a single control panel across all services. |
| `agent-platform` | Autonomous multi-agent workflows (SDLC, incident, cost-optimiser), LangGraph orchestration, MCP tool servers, OPA safety enforcement | Queries `ai-dev-portal`'s Autonomy Backend API (`GET /api/autonomy/entities/:kind/:namespace/:name`) so its OPA policy engine enforces each team's `CRAWL / WALK / RUN` setting and risk tier. |

---

## C4 Level 1 — System Context Diagram

```mermaid
flowchart TB
    subgraph Users["Personas"]
        DEV["Developer (Daily Service Work & Golden Paths)"]
        LEAD["Tech Lead (PR Quality, Security & Reviews)"]
        PLAT["Platform Team (Templates & Catalog Governance)"]
        EXEC["Engineering Leader (DORA & AI ROI Metrics)"]
    end

    PORTAL["ai-dev-portal (Backstage Control Plane UI & APIs)"]

    subgraph External["External Systems & Peer Platforms"]
        IDP["Identity Provider (GitHub / Microsoft Entra ID / Google OIDC)"]
        GH["Source Control (GitHub Repositories & Org Discovery)"]
        LLM["LLM Providers via LiteLLM (OpenAI / Anthropic / Bedrock / Local Mock)"]
        CCP["cloud-control-plane (FinOps & Inventory API)"]
        AGP["agent-platform (Autonomous Agent Orchestrator)"]
        AWS_CI["AWS CI/CD (CodeConnections, CodePipeline V2, CodeBuild, EKS / ECS)"]
        AZ_CI["Azure CI/CD (Azure Pipelines, Workload Identity, AKS)"]
        GCP_CI["GCP CI/CD (Cloud Build 2nd Gen, Cloud Deploy, Skaffold, GKE)"]
    end

    DEV -->|"Uses catalog, AI panel, templates"| PORTAL
    LEAD -->|"Sets autonomy tiers, reviews scans"| PORTAL
    PLAT -->|"Maintains golden paths & TechDocs"| PORTAL
    EXEC -->|"Inspects DORA & AI adoption KPIs"| PORTAL

    PORTAL -->|"OIDC login & group RBAC"| IDP
    PORTAL -->|"Catalog sync & PR scaffolding"| GH
    PORTAL -->|"AI completions & token tracking"| LLM
    PORTAL -->|"Reads service cost & compliance"| CCP
    AGP -->|"Reads entity autonomy & risk tier"| PORTAL

    PORTAL -->|"Queries pipeline status & deploys"| AWS_CI
    PORTAL -->|"Queries pipeline status & deploys"| AZ_CI
    PORTAL -->|"Queries pipeline status & deploys"| GCP_CI
```

---

## C4 Level 2 — Container Diagram

```mermaid
flowchart LR
    BROWSER["Backstage React Frontend (packages/app)"]

    subgraph Backend["Backstage New Backend System (packages/backend)"]
        CORE["Core Services (Catalog, Scaffolder, Search, TechDocs, Auth & Permissions)"]
        AI_BE["ai-assistant-backend (Explain, Test Gen, PR Review, Runbook, Incident Summary)"]
        AUTO_BE["autonomy-backend (CRAWL / WALK / RUN & Low/Med/Critical Policy API)"]
        DORA_BE["dora-metrics-backend (Lead Time, Freq, CFR, MTTR, AI Acceptance & Cost)"]
        PIPE_BE["pipeline-status & Security Collector (AWS / Azure / GCP + Scan Results)"]
        COST_BE["cost-card Proxy (cloud-control-plane FinOps Client + Offline Fallback)"]
    end

    subgraph DataAndAI["Supporting Services"]
        PG["PostgreSQL (Catalog, Autonomy State, AI Action Audit Log, DORA Events)"]
        OBJ["Object Storage (S3 / Azure Blob / GCS TechDocs Artifacts)"]
        LITELLM["LiteLLM Model Gateway (Model Routing, Budgets & Local Mock)"]
        OTEL["OpenTelemetry Collector (Traces & Metrics)"]
    end

    BROWSER -->|"HTTPS / JSON + OIDC Session"| CORE
    BROWSER -->|"Component Card Requests"| AI_BE
    BROWSER -->|"Autonomy Settings"| AUTO_BE
    BROWSER -->|"Metrics Queries"| DORA_BE
    BROWSER -->|"Pipeline & Scan Cards"| PIPE_BE
    BROWSER -->|"Cost Card Queries"| COST_BE

    AI_BE -->|"OpenAI-compatible /v1/chat/completions"| LITELLM
    AI_BE -->|"Logs every AI action & token cost"| PG
    CORE -->|"Catalog & Scaffolder persistence"| PG
    CORE -->|"Publishes & serves HTML docs"| OBJ
    AUTO_BE -->|"Persists entity policies & audit trail"| PG
    DORA_BE -->|"Persists deploy/incident/AI events"| PG

    DORA_BE -->|"Polls AWS/Azure/GCP pipeline APIs"| PIPE_BE
    Backend -->|"OTLP HTTP/gRPC spans"| OTEL
```

---

## Sequence Diagram — "Create Service on GCP"

This end-to-end sequence traces a developer creating a Python FastAPI service on Google Cloud using a golden-path template (`templates/python-fastapi`), publishing via Cloud Build (2nd gen GitHub repo), security gates (Semgrep, OSV-Scanner/Trivy, Checkov, Cosign, SBOM), Cloud Deploy (`dev -> stage -> prod`), and live feedback into Backstage DORA & Pipeline cards.

```mermaid
sequenceDiagram
    actor Dev as Developer
    participant UI as Backstage App (Frontend)
    participant Scaf as Scaffolder Backend
    participant Auto as Autonomy Backend
    participant GH as GitHub (New Repo)
    participant CB as GCP Cloud Build (2nd Gen)
    participant AR as Artifact Registry & GCS
    participant CD as GCP Cloud Deploy (Skaffold + GKE)
    actor Lead as Tech Lead / Release Approver
    participant Dora as DORA & Pipeline Backends

    Dev->>UI: Select "python-fastapi" golden path (cloud=gcp, envs=dev/stage/prod, tier=medium, autonomy=WALK)
    UI->>Scaf: Execute Scaffolder task with form parameters
    Scaf->>Scaf: Render app code, pytest tests, Dockerfile, Helm chart, Terraform & GCP CI/CD files
    Note right of Scaf: Renders cloudbuild.yaml, clouddeploy.yaml, skaffold.yaml & app Terraform
    Scaf->>GH: Create repository, push initial commit & catalog-info.yaml
    Scaf->>Auto: Register default autonomy policy (mode=WALK, riskTier=medium)
    Scaf-->>UI: Return catalog entity ref & repository URL

    GH->>CB: Trigger Cloud Build on push to main
    CB->>CB: Run unit tests, Semgrep (SAST), OSV-Scanner/Trivy (deps), Checkov (IaC)
    CB->>CB: Build container image, Trivy image scan, generate SPDX SBOM, cosign sign
    CB->>AR: Push signed image & SBOM/scan attestations
    CB->>CD: Create Cloud Deploy release (dev -> stage -> prod pipeline)
    CD->>CD: Deploy via Skaffold to GKE dev & verify smoke checks
    CD->>CD: Promote & deploy to GKE stage
    CD-->>Lead: Pause at prod target (requireApproval = true)
    Lead->>CD: Approve production rollout
    CD->>CD: Deploy signed image to GKE prod & verify health

    Dora->>CB: Poll build & security scan results (SAST/deps/IaC/image/cosign)
    Dora->>CD: Poll rollout timestamps & release approval state
    CB-->>Dora: Return commit-to-deploy lead time & scan pass summary
    Dora->>Dora: Recompute Lead Time, Deploy Freq, CFR & MTTR
    Dev->>UI: Open component page -> see live Pipeline Status, Security Results, Cost & DORA cards
```

---

## Multi-Cloud Hosting & Golden-Path CI/CD Topology

The portal itself can run on AWS EKS, Azure AKS, or GCP GKE, and its templates generate native pipelines matching each cloud's native delivery primitives.

| Layer | AWS | Azure | GCP |
|---|---|---|---|
| **Source Trigger** | GitHub via AWS CodeConnections *(CodeCommit excluded; closed to new customers)* | Azure Repos or GitHub | GitHub via Cloud Build 2nd gen repositories |
| **Build & Security Scan** | AWS CodeBuild (`buildspec.yml`) | Azure Pipelines (`azure-pipelines.yml` stages) | Cloud Build (`cloudbuild.yaml`) |
| **Orchestration** | AWS CodePipeline V2 (Terraform-managed) | Azure Pipelines multi-stage YAML | Cloud Build triggers + Cloud Deploy |
| **Kubernetes Delivery** | CodeBuild deploy stage running Helm on EKS *(Note: AWS CodeDeploy applies only to EC2, ECS, or Lambda; an ECS + CodeDeploy blue/green variant is also supplied in templates)* | Azure Pipelines deploy job with Helm to AKS | Cloud Deploy delivery pipeline with Skaffold to GKE |
| **Manual Approval** | CodePipeline `Approval` action before prod deploy | Azure DevOps Environment approval gates (`stage`, `prod`) | Cloud Deploy `requireApproval: true` on `prod` target |
| **Artifacts & Registry** | Amazon ECR + S3 | Azure Container Registry (ACR) + Azure Artifacts | Artifact Registry + Cloud Storage |
| **Managed Backing Store** | Amazon RDS PostgreSQL + S3 + Secrets Manager | Azure Database for PostgreSQL + Blob + Key Vault | Cloud SQL PostgreSQL + GCS + Secret Manager |
| **Workload Identity** | EKS Pod Identity / IAM OIDC Role | Azure Workload Identity Federation | GKE Workload Identity Federation |

### Security Controls in Every Generated Pipeline

Every golden-path pipeline (`aws`, `azure`, `gcp`) embeds deterministic security gates before promotion and reports normalized SARIF/JSON findings to `pipeline-status`:
1. **SAST:** Semgrep (`p/default`, `p/owasp-top-ten`, language rulesets).
2. **Dependency Scan:** Trivy filesystem (`trivy fs`) and/or Google OSV-Scanner (`osv-scanner`).
3. **IaC Scan:** Checkov (`checkov -d terraform/`) enforcing encryption, least privilege, and private networking.
4. **Container Image Scan & SBOM:** Trivy image scan (`HIGH`/`CRITICAL` fail gate) + CycloneDX/SPDX SBOM emission.
5. **Artifact Provenance:** Keyless or KMS-backed `cosign sign` before pushing/promoting runtime digests.

---

## AI Assistant, Gateway, & Autonomy Governance

### Model Gateway (`LiteLLM`)
- All AI capabilities (`explain-service`, `write-tests`, `review-pr`, `draft-runbook`, `summarize-incident`) call `ai-assistant-backend`, which sends requests exclusively through the LiteLLM gateway (`gateway/litellm_config.yaml`).
- **Offline / CI Mode:** Setting `AI_PROVIDER_MODE=mock` routes requests through an in-process deterministic mock responder with identical response schema, token accounting, and Postgres audit logging so tests and local demos pass without API keys.
- **Auditability & Telemetry:** Every invocation records `{id, entityRef, userRef, actionType, model, promptHash, tokenCount, estimatedCostUsd, acceptedByDeveloper, latencyMs, createdAt}` in PostgreSQL and emits an OpenTelemetry span (`ai.assistant.request`).

### Autonomy Tiers (`CRAWL / WALK / RUN`) x Risk Classification

Teams configure each component's autonomy policy in Backstage (`plugins/autonomy`), persisted by `autonomy-backend`, validated by Backstage Permissions RBAC (only `tech-leads`, `platform-team`, or `security-approvers` can elevate autonomy), and queried by both the AI Assistant and external agents (`agent-platform`):

| Risk Tier | `CRAWL` (Humans Prompt) | `WALK` (Humans Approve) | `RUN` (Humans Set Policy) |
|---|---|---|---|
| **Low** *(docs, unit tests, sandbox)* | Suggest snippet only; developer copies | Agent drafts PR in sandbox; developer merges | Auto-applies to sandbox branch / auto-commits tests if checks pass |
| **Medium** *(app code, config, non-prod IaC)* | Suggest diff only; no branch writes | Agent opens PR; requires CI gates + 1 human approval | Allowed in `dev`/`stage` within budget & passing SAST/tests; `prod` gated |
| **Critical** *(prod deploy, IAM, secrets, DB schema)* | Read-only diagnosis; blocked from write actions | Blocked unless explicit multi-party `security-approvers` sign-off | Always requires human cryptographic/OIDC authorization — never unattended |

---

## Authentication, Authorization & Data Model

- **OIDC Authentication:** Backstage auth supports GitHub, Microsoft Entra ID, and Google OIDC providers via environment configuration, plus a guest/mock OIDC development profile for offline Compose demos.
- **Permission Framework:** Backstage Permission Policy enforces group-based RBAC:
  - `developers`: Read catalog, run scaffolder, invoke AI assistant, trigger non-prod workflows.
  - `tech-leads`: Approve `WALK` autonomy changes for owned components, approve `stage` promotions.
  - `platform-team`: Manage golden-path templates, global catalog ingestion rules, TechDocs.
  - `security-approvers`: Approve `critical` autonomy overrides and `prod` release gates.
  - `engineering-leaders`: Read org-wide DORA & AI ROI analytics.
- **Relational Schema (`PostgreSQL`):**
  - `autonomy_policies` (`entity_ref PK, mode, risk_tier, max_daily_ai_cost_usd, updated_by, updated_at`)
  - `autonomy_audit_log` (`id, entity_ref, previous_mode, new_mode, actor, reason, created_at`)
  - `ai_action_logs` (`id, entity_ref, action_type, actor, model, prompt_tokens, completion_tokens, cost_usd, accepted, created_at`)
  - `dora_deployments` (`id, entity_ref, provider, pipeline_id, commit_sha, env, status, lead_time_seconds, deploy_cost_usd, deployed_at`)
  - `dora_incidents` (`id, entity_ref, severity, opened_at, resolved_at, cause_deployment_id`)
  - `pipeline_scan_results` (`id, entity_ref, provider, run_id, sast_findings, vuln_critical, vuln_high, iac_failed, sbom_uri, cosign_verified, recorded_at`)

---

## Planned Architecture Decision Records (`docs/adr/`)

1. **[`ADR-001`](adr/ADR-001-backstage-new-backend-system.md): Adopt Backstage New Backend System** — Dependency-injection module registration (`createBackend()`), cleanly isolated plugin backend boundaries, and simplified extension testing via `@backstage/backend-test-utils`.
2. **[`ADR-002`](adr/ADR-002-metrics-source-of-truth.md): DORA Metrics Source of Truth** — Normalize native deployment events directly from CodePipeline V2, Azure Pipelines, and Cloud Build / Cloud Deploy paired with an explicit incident webhook into PostgreSQL rather than relying on manually entered spreadsheets or git-tag approximations.
3. **[`ADR-003`](adr/ADR-003-litellm-model-gateway.md): Standardize on LiteLLM as Model Gateway** — Decouples Backstage plugins from cloud/vendor LLM SDKs, provides unified cost attribution and fallback routing across Bedrock/Anthropic/OpenAI/Ollama, and aligns cleanly with `agent-platform`.

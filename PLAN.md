# Implementation Plan — `ai-dev-portal`

This document defines the complete repository layout, module interfaces, verification strategy, and milestone build sequence for **`ai-dev-portal`**, an open-source Backstage-based AI software delivery portal supporting AWS, Azure, and GCP native CI/CD.

---

## 1. Repository Layout

```text
ai-dev-portal/
├── .github/
│   ├── ISSUE_TEMPLATE/
│   │   └── good-first-issue.md          # Standardized contributor template
│   └── workflows/
│       └── ci.yml                       # Lint, typecheck, Jest, backend, Playwright, templates, Terraform/Checkov
├── LICENSE                              # Apache 2.0 license
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── README.md                            # Product Statement, Objective, Quick Start, Screenshots/Demo Walkthrough
├── package.json                         # Yarn workspace root (Backstage monorepo)
├── app-config.yaml                      # Base Backstage config (catalog, OIDC, proxy, integrations, TechDocs)
├── app-config.local.yaml                # Offline Docker Compose config (mock LLM, sample catalog, Postgres)
├── packages/
│   ├── app/                             # Backstage React frontend (entity tabs, plugins UI, TechDocs, OIDC sign-in)
│   └── backend/                         # Backstage new backend system (`createBackend()`, permission module, OTel)
├── plugins/
│   ├── ai-assistant/                    # Frontend component panel (Explain, Write Tests, PR Review, Runbook, Incident)
│   ├── ai-assistant-backend/            # LiteLLM client + offline mock, prompt templates, Postgres action audit log
│   ├── autonomy/                        # Frontend card/tab to inspect & update component CRAWL/WALK/RUN & risk tier
│   ├── autonomy-backend/                # Autonomy policy REST API + Postgres store (consumed by Backstage & agent-platform)
│   ├── dora-metrics/                    # Org & service DORA + AI acceptance & cost-per-change charts
│   ├── dora-metrics-backend/            # Collectors (CodePipeline V2, Azure Pipelines, Cloud Build/Deploy) + incident webhook
│   ├── cost-card/                       # Frontend card showing monthly cloud spend & forecast from cloud-control-plane
│   ├── pipeline-status/                 # Frontend card showing multi-cloud pipeline runs + Semgrep/Trivy/Checkov/Cosign badges
│   └── pipeline-status-backend/         # Normalized cloud CI/CD run & security scan collector with offline fixture provider
├── templates/
│   ├── python-fastapi/                  # Golden path: FastAPI + pytest + Dockerfile + Helm + Terraform + cloud CI/CD
│   │   ├── template.yaml                # Scaffolder v1beta3 parameters (cloud, envs, deployTarget, riskTier, autonomy)
│   │   ├── docs/index.md                # TechDocs page for template
│   │   └── skeleton/
│   │       ├── app/                     # FastAPI source, tests, Dockerfile, .semgrep.yml
│   │       ├── chart/                   # Helm chart for EKS / AKS / GKE
│   │       ├── infra/                   # Service-level Terraform (RDS/AzurePG/CloudSQL, S3/Blob/GCS, IAM)
│   │       ├── catalog-info.yaml
│   │       ├── aws/                     # buildspec.yml, Terraform CodePipeline V2 + CodeBuild (EKS Helm + ECS CodeDeploy variant)
│   │       ├── azure/                   # azure-pipelines.yml (build/scan/ACR/Helm/WIF + Environments dev/stage/prod)
│   │       └── gcp/                     # cloudbuild.yaml, clouddeploy.yaml (prod requireApproval), skaffold.yaml
│   ├── java-spring/                     # Golden path: Spring Boot 3 + Maven + JUnit + Dockerfile + Helm + Terraform + cloud CI/CD
│   │   ├── template.yaml
│   │   ├── docs/index.md
│   │   └── skeleton/                    # app/, chart/, infra/, catalog-info.yaml, aws/, azure/, gcp/
│   └── node-express/                    # Golden path: Node/TypeScript Express + Vitest/Jest + Dockerfile + Helm + Terraform + cloud CI/CD
│       ├── template.yaml
│       ├── docs/index.md
│       └── skeleton/                    # app/, chart/, infra/, catalog-info.yaml, aws/, azure/, gcp/
├── catalog/
│   ├── all.yaml                         # Root location importing groups, systems, components, APIs, templates
│   ├── groups.yaml                      # platform-team, payments-team, mobile-team, security-approvers, engineering-leaders
│   ├── systems.yaml                     # ai-dev-portal, payments-platform, retail-banking
│   ├── components/                      # Sample services annotated for aws, azure, and gcp with SLOs & pipeline IDs
│   └── apis.yaml                        # OpenAPI specs for portal REST endpoints & sample services
├── gateway/
│   ├── litellm_config.yaml              # Model routing, fallbacks & budget guardrails (bedrock / anthropic / openai / ollama)
│   └── otel-collector-config.yaml       # OpenTelemetry collector pipeline
├── infra/
│   ├── modules/common/                  # Shared naming, tags, validation contract across clouds
│   ├── aws/                             # VPC, private EKS, RDS Postgres, S3 TechDocs, ECR, Secrets Mgr, Pod Identity, Ingress
│   ├── azure/                           # VNet, private AKS, Azure PG Flexible Server, Blob, ACR, Key Vault, Workload ID, Ingress
│   └── gcp/                             # VPC, private GKE, Cloud SQL PG, GCS, Artifact Registry, Secret Mgr, Workload ID, Ingress
├── pipelines/
│   ├── aws/                             # Portal's own AWS CodePipeline V2 (Terraform) + buildspec-*.yml (EKS Helm & ECS variant)
│   ├── azure/                           # Portal's own azure-pipelines.yml (AKS Helm, WIF, Key Vault, Environments)
│   └── gcp/                             # Portal's own cloudbuild.yaml + clouddeploy.yaml + skaffold.yaml (GKE requireApproval)
├── deploy/
│   ├── docker-compose.yml               # Local stack: Postgres, LiteLLM (mock), OTel collector, WireMock/cloud-control-plane mock, Backstage
│   └── helm/ai-dev-portal/              # Cross-cloud Helm chart + values-{aws,azure,gcp}.yaml + ExternalSecret manifests
├── docs/
│   ├── ARCHITECTURE.md                  # C4 diagrams, GCP creation sequence diagram, autonomy & security architecture
│   ├── good-first-issues.md             # Specification of 10 starter issues for community onboarding
│   └── adr/
│       ├── ADR-001-backstage-new-backend-system.md
│       ├── ADR-002-metrics-source-of-truth.md
│       └── ADR-003-litellm-model-gateway.md
└── tests/
    ├── e2e/                             # Playwright specs (catalog, AI assistant, autonomy, create-service golden path)
    └── templates/                       # Dry-run Nunjucks/template render & schema/Terraform/YAML validators for aws, azure, gcp
```

---

## 2. Core Component & API Contracts

### 2.1 Autonomy Backend (`plugins/autonomy-backend`)
- `GET /api/autonomy/entities/:kind/:namespace/:name` -> `{ entityRef, mode: "CRAWL" | "WALK" | "RUN", riskTier: "low" | "medium" | "critical", maxDailyAiCostUsd, allowedActions, requiresHumanApproval, updatedBy, updatedAt }`
- `PUT /api/autonomy/entities/:kind/:namespace/:name` -> validates RBAC permission (`autonomy.policy.update`), checks transition rules (elevating `critical` resources to `WALK`/`RUN` or modifying budget requires `tech-leads` or `security-approvers`), writes append-only row to `autonomy_audit_log`.
- `POST /api/autonomy/evaluate` -> `{ entityRef, action, environment, riskTier }` -> `{ decision: "allow" | "needs_approval" | "deny", reason }` (used by both the UI and `agent-platform`).

### 2.2 AI Assistant Backend (`plugins/ai-assistant-backend`)
- `POST /api/ai-assistant/actions` -> `{ entityRef, actionType: "explain" | "write-tests" | "review-pr" | "draft-runbook" | "summarize-incident", inputContext }`
  - Checks component autonomy mode & daily cost cap first.
  - Sends completion request to LiteLLM (or deterministic offline mock responder when `AI_PROVIDER_MODE=mock`).
  - Inserts immutable audit record into `ai_action_logs` and returns `{ actionId, summary, generatedContent, model, tokensUsed, costUsd, policyMode }`.
- `POST /api/ai-assistant/actions/:actionId/feedback` -> records `{ accepted: boolean }` to feed DORA + AI acceptance rate.

### 2.3 DORA & AI Metrics Backend (`plugins/dora-metrics-backend`)
- `GET /api/dora/summary?entityRef=&windowDays=30` -> `{ leadTimeHours, deploymentFrequencyPerWeek, changeFailureRatePercent, mttrHours, aiAcceptanceRatePercent, costPerSuccessfulChangeUsd, timeToFirstDeployMinutes, series }`
- `POST /api/dora/incidents` -> webhook accepting `{ entityRef, severity, openedAt, resolvedAt, causeDeploymentId }`.
- Pluggable collectors (`CodePipelineCollector`, `AzurePipelinesCollector`, `CloudBuildDeployCollector`, plus offline fixture seeder).

### 2.4 Pipeline Status & Security Results (`plugins/pipeline-status-backend`)
- `GET /api/pipeline-status/entities/:kind/:namespace/:name` -> returns normalized latest runs across `aws` (CodePipeline V2 + CodeBuild), `azure` (Azure Pipelines), or `gcp` (Cloud Build + Cloud Deploy) with stage states, manual approval pending indicators, and structured security gate results (`semgrep`, `trivyFsOrOsv`, `checkov`, `trivyImage`, `sbom`, `cosignSigned`).

### 2.5 Cost Card (`plugins/cost-card`)
- Queries `cloud-control-plane` via Backstage backend proxy (`/api/proxy/cloud-control-plane/finops/summary?app=...`), displaying MTD spend, month-end forecast, budget status, and idle/compliance warnings; falls back cleanly to embedded sample cost data when `cloud-control-plane` is not running.

---

## 3. Milestone Execution Plan

| Milestone | Scope & Deliverables | Automated Verification |
|---|---|---|
| **M1 — Foundation, Docs, ADRs & Governance** | Repo initialization (commit author `Venugopal A.R.`), `LICENSE` (Apache 2.0), `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `.github/ISSUE_TEMPLATE/good-first-issue.md`, `docs/good-first-issues.md`, `docs/adr/ADR-001..003`, sample catalog (`catalog/`), gateway configs (`gateway/`), root Backstage workspace & config files (`package.json`, `app-config.yaml`, `app-config.local.yaml`), base TechDocs setup. | Workspace dependency & YAML schema validation; attribution hygiene check (zero consulting company names, zero forbidden generated-by markers). |
| **M2 — Backstage Core, Permission RBAC & All 5 Plugins** | `packages/app`, `packages/backend` (new backend system + OIDC + Permission Policy + OTel), and all frontend/backend plugins: `ai-assistant`, `autonomy`, `dora-metrics`, `pipeline-status`, `cost-card`, complete with TypeScript types, SQLite/Postgres migrations/stores, offline mock providers, and per-plugin Jest unit & backend API integration tests. | `yarn lint`, `yarn tsc`, `yarn test` (Jest suite passing across all plugins and backend RBAC/API integration tests). |
| **M3 — Golden-Path Scaffolder Templates (`AWS`, `Azure`, `GCP`)** | Complete templates in `templates/python-fastapi/`, `templates/java-spring/`, and `templates/node-express/`. Each skeleton renders runnable app + unit tests, Dockerfile, Helm chart, app Terraform, `catalog-info.yaml`, TechDocs `docs/index.md`, and native cloud CI/CD (`aws` CodePipeline V2 + buildspec + EKS Helm + documented ECS/CodeDeploy blue/green variant; `azure` multi-stage YAML + WIF + AKS; `gcp` Cloud Build + Cloud Deploy + Skaffold + `requireApproval`), all embedding Semgrep, Trivy/OSV-Scanner, Checkov, SBOM, and `cosign`. | `tests/templates/` dry-run rendering & validator tests executing all 3 languages x 3 clouds (9 combinations), verifying valid YAML/HCL/Dockerfiles/Helm and security scanner stages; Python/Node template skeletons execute their own unit tests. |
| **M4 — Portal Cloud Infrastructure (Terraform) & Portal Native CI/CD** | Multi-cloud Terraform under `infra/{modules/common,aws,azure,gcp}` (private EKS/AKS/GKE, managed Postgres, S3/Blob/GCS, ECR/ACR/Artifact Registry, External Secrets Operator, Workload/Pod Identity with read permissions to cloud pipeline APIs, TLS Ingress, CloudWatch/Azure Monitor/Cloud Monitoring). Native CI/CD for the portal itself under `pipelines/{aws,azure,gcp}/` (EKS/AKS/GKE + AWS ECS/CodeDeploy reference + dev/approval/prod + security scans + Playwright stage). | `terraform fmt -check`, `terraform validate`, `.tflint.hcl` (`tflint --recursive`), `checkov` IaC security scan with zero unmitigated failures, and native Terraform tests (`terraform test`). |
| **M5 — Helm Chart, Local Docker Compose Demo, Playwright E2E, README & CI** | Production Helm chart `deploy/helm/ai-dev-portal/` (`values-{aws,azure,gcp}.yaml`), full offline `deploy/docker-compose.yml` + seed scripts, comprehensive `README.md` (with Product Statement, Quick Start, Architecture & Cloud Comparison, Demo Script, and Screenshots/ASCII preview), Playwright E2E tests (`tests/e2e/`) exercising catalog browsing, AI Assistant invocation, Autonomy update, and Create-Service flow, `.github/workflows/ci.yml`, push to `arvenugopal/ai-dev-portal`, and create 10 `good first issue` GitHub issues. | Full Playwright E2E suite passing against running local portal, Docker Compose validation, full GitHub Actions CI green across all jobs. |

---

## 4. Verification Criteria Before Moving Between Milestones
Every milestone requires:
1. Clean lint & type check (`yarn lint`, `yarn tsc`).
2. Zero regression in existing Jest, template dry-run, Terraform, or Playwright suites.
3. Attribution audit: every commit authored by `Venugopal A.R. <venugopal.ar@gmail.com>`, zero prohibited strings, zero real secrets or client data.

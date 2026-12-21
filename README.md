# `ai-dev-portal` — Open-Source Multi-Cloud AI Developer Portal

> **Reference Build Notice:** `ai-dev-portal` is an open-source reference build designed for local evaluation, architecture validation, and bootstrapping engineering portals with sample data. No real enterprise credentials, customer records, or live cloud spend figures are included.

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

## Objective

Provide an extensible Backstage (New Backend System) reference portal that lets a developer open one web interface, scaffold a compliant microservice targeting **AWS**, **Azure**, or **GCP** with that cloud's native CI/CD pipeline and mandatory security gates, inspect live pipeline and FinOps cost telemetry, govern AI agent autonomy per risk tier, and measure delivery plus AI ROI metrics across the organization.

---

## Quick Start (Offline Local Demo — Zero Cloud Keys Required)

### Option A: Run Directly with Node 24+

```bash
npm ci
npm run build
AI_PROVIDER_MODE=mock STORAGE_MODE=sqlite npm start
# Open http://localhost:7007
```

### Option B: Run Full Stack with Docker Compose (`Postgres + LiteLLM + OTel + Portal`)

```bash
cp .env.example .env
docker compose -f deploy/docker-compose.yml up --build
# Open http://localhost:7007
```

### Run Verification Suites

```bash
npm run lint           # ESLint strict TypeScript rules
npm run tsc            # TypeScript compiler check across workspaces
npm test               # Jest unit, backend RBAC/API, and 9-combo template dry-run tests
npm run test:e2e       # Playwright browser E2E suite (Catalog -> AI -> Create Service -> DORA -> TechDocs)
```

---

## Interactive Portal Views & 3-Minute Demo Flow

1. **Software Catalog (`/`):** Filter seeded microservices by cloud (`aws`, `azure`, `gcp`) and inspect owner, pipeline provider, SLO target, autonomy badge (`CRAWL` / `WALK` / `RUN`), and risk tier (`low` / `medium` / `critical`).
2. **Component Inspector Panels:**
   * **AI Engineering Assistant (`plugins/ai-assistant`):** Run *Explain Service*, *Write Unit Tests*, *Review PR*, *Draft Runbook*, or *Summarize Incident* via LiteLLM (or deterministic offline mock), record developer acceptance feedback, and track daily spend caps.
   * **AI Autonomy Policy (`plugins/autonomy`):** Inspect or adjust component autonomy (`CRAWL` / `WALK` / `RUN`) enforced by RBAC (`security-approvers` required for `critical` elevations).
   * **Pipeline Status & Security Gates (`plugins/pipeline-status`):** Inspect latest native CI/CD stages plus **Semgrep (SAST)**, **Trivy / OSV-Scanner**, **Checkov**, **SBOM**, and **Cosign** verification results.
   * **Cloud Cost Card (`plugins/cost-card`):** Displays MTD spend, forecasted spend, and guardrail compliance fetched from `cloud-control-plane` (or embedded offline fixtures).
3. **Create Service — Golden Paths (`templates/`):** Select `python-fastapi`, `java-spring`, or `node-express`, choose `gcp`, `aws`, or `azure`, and scaffold app code, tests, hardened `Dockerfile`, Helm chart, app Terraform, and native CI/CD files.
4. **DORA & AI Value Metrics:** Inspect Lead Time, Deployment Frequency, Change Failure Rate, MTTR, AI Acceptance Rate, and Cost per Successful Change across clouds.
5. **TechDocs Browser:** Browse `docs/ARCHITECTURE.md`, ADRs, and per-plugin/per-template docs directly inside the portal.

---

## Architecture Summary

Full C4 Context, Container, and *"Create Service on GCP"* sequence diagrams live in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), alongside ADRs in [`docs/adr/`](docs/adr/):
- [`ADR-001`](docs/adr/ADR-001-backstage-new-backend-system.md): Backstage New Backend System (`createBackendPlugin`, `coreServices`).
- [`ADR-002`](docs/adr/ADR-002-metrics-source-of-truth.md): DORA & AI ROI normalized from native cloud pipeline events + incident webhooks.
- [`ADR-003`](docs/adr/ADR-003-litellm-model-gateway.md): Standardized LiteLLM model gateway + offline mock parity.

### Multi-Cloud CI/CD Mapping (Golden Paths & Portal Self-Delivery)

| Stage | AWS | Azure | GCP |
|---|---|---|---|
| **Source** | GitHub via AWS CodeConnections *(no CodeCommit)* | Azure Repos / GitHub | GitHub via Cloud Build 2nd Gen |
| **Build & Security Scans** | CodeBuild (`buildspec.yml`) | Azure Pipelines multi-stage YAML | Cloud Build (`cloudbuild.yaml`) |
| **Kubernetes Delivery** | CodeBuild Helm stage to **EKS** *(CodeDeploy is ECS/EC2/Lambda only; optional ECS blue/green variant included)* | Azure Pipelines Helm deploy to **AKS** via WIF | Cloud Deploy + Skaffold Helm to **GKE** |
| **Prod Approval Gate** | CodePipeline V2 `Manual` approval stage | Azure DevOps Environment approval (`prod`) | Cloud Deploy `requireApproval: true` (`prod`) |
| **Security Gates** | Semgrep, Trivy FS, Checkov, Trivy image, SPDX SBOM, Cosign | Semgrep, Trivy/OSV, Checkov, Trivy image, SBOM, Cosign | Semgrep, OSV-Scanner, Checkov, Trivy image, SBOM, Cosign |
| **Portal IaC Stack** | [`infra/aws/`](infra/aws/main.tf) | [`infra/azure/`](infra/azure/main.tf) | [`infra/gcp/`](infra/gcp/main.tf) |

---

## Peer Platform Repositories (3-Repo Architecture)

1. **`cloud-control-plane`** (`arvenugopal/cloud-control-plane`): Multi-cloud landing zones, Crossplane claims, FOCUS FinOps aggregation, OPA/Kyverno guardrails, and drift/inventory APIs consumed by `plugins/cost-card`.
2. **`ai-dev-portal`** *(this repository)*: Developer catalog, golden-path scaffolder, interactive AI assistant, DORA metrics, pipeline/security views, and the Autonomy Policy REST API (`plugins/autonomy-backend`).
3. **`agent-platform`**: Autonomous multi-agent workflows (SDLC, incident, cost optimization) whose OPA policy layer queries this portal's Autonomy API before permitting agent actions.

---

## License & Community

- Licensed under the [Apache License 2.0](LICENSE).
- See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and the 10 starter contributor tasks in [`docs/good-first-issues.md`](docs/good-first-issues.md).

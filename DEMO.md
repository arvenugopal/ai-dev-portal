# `ai-dev-portal` — Demo Guide

> **Reference Build:** Runs completely offline with synthetic catalog data, SQLite storage, and a deterministic AI mock mode. No cloud account or LLM API key is required.

---

## 1. Quick Live Web UI Demo (`http://localhost:7007`)

```bash
npm ci
npm run build
AI_PROVIDER_MODE=mock STORAGE_MODE=sqlite npm start
```

Open **`http://localhost:7007`** in your browser and follow this 3-minute walkthrough:

1. **Software Catalog (`Catalog` tab):**
   - Filter microservices by cloud (`AWS`, `Azure`, `GCP`).
   - Click **Inspect** on `payments-ledger-api` (or any seeded service).
2. **AI Autonomy Governance & FinOps:**
   - Toggle the component's autonomy policy between `CRAWL`, `WALK`, and `RUN` (enforced by RBAC).
   - Point out the **Cloud Cost Card** (fed by `cloud-control-plane`) and **Pipeline & Security Gates** (`Semgrep`, `Trivy / OSV-Scanner`, `Checkov`, `SBOM`, `Cosign`).
3. **AI Engineering Assistant:**
   - Click **Explain Service**, **Write Unit Tests**, **Review PR**, **Draft Runbook**, or **Summarize Incident** to demonstrate LiteLLM assistant actions with daily spend caps.
4. **Golden-Path Service Creation (`Create Service` tab):**
   - Select `python-fastapi` (or `java-spring` / `node-express`), choose `GCP`, `AWS` (`eks-helm` or `ecs-codedeploy`), or `Azure`, and scaffold a complete service repository with native CI/CD.
5. **Delivery & AI Value (`DORA & AI Metrics` and `TechDocs` tabs):**
   - Show Lead Time, Deployment Frequency, Change Failure Rate, MTTR, AI Acceptance Rate, Cost per Successful Change, and embedded architecture TechDocs.

---

## 2. Full Stack Demo with Docker Compose

Starts **Postgres + LiteLLM + OpenTelemetry Collector + Portal**:

```bash
cp .env.example .env
docker compose -f deploy/docker-compose.yml up --build
# Open http://localhost:7007
```

---

## 3. Automated Test & Browser E2E Verification

```bash
npm run lint           # ESLint strict TypeScript rules
npm run tsc            # TypeScript compiler check
npm test               # Jest unit, RBAC/API, and 9-combo template dry-run tests
npm run test:e2e       # Playwright Chromium E2E across all portal tabs
```

---

## 4. Connected 3-Repo Demo Flow

1. [`cloud-control-plane`](https://github.com/arvenugopal/cloud-control-plane) feeds cost and compliance status into this portal's cards.
2. This portal stores each component's `CRAWL / WALK / RUN` autonomy policy.
3. [`agent-platform`](https://github.com/arvenugopal/agent-platform) queries that autonomy policy via REST before executing automated SDLC, incident, or FinOps actions.

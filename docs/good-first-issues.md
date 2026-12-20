# Good First Issues (Community Roadmap)

The following 10 starter issues are designed for contributors looking to extend templates, delivery metrics, and multi-cloud security gates in `ai-dev-portal`.

1. **`[template]` Add Go Gin golden-path template (`templates/go-gin/`)** — Provide `aws`, `azure`, and `gcp` pipeline skeletons with `golangci-lint`, `govulncheck`, Checkov, and Helm chart defaults.
2. **`[template]` Add Python Worker (SQS / Service Bus / PubSub) template variant** — Extend `templates/python-fastapi/` with an optional async queue consumer skeleton and Helm HPA configuration.
3. **`[template]` Add AWS Lambda container image option to golden paths** — Document and implement a serverless container pipeline branch in `templates/python-fastapi/skeleton/aws/` alongside EKS Helm and ECS CodeDeploy.
4. **`[metric]` Add PR review wait time metric to `dora-metrics-backend`** — Track time from pull request opened to first non-bot approval and expose it on the DORA frontend card.
5. **`[metric]` Track AI test generation coverage uplift in `ai-assistant-backend`** — Record optional post-generation test count metadata when developers accept `write-tests` actions.
6. **`[metric]` Add CSV and JSON export endpoint to `plugins/dora-metrics-backend`** — Support downloading monthly DORA and AI ROI metrics for engineering leadership reviews.
7. **`[cloud check]` Add gitleaks secret-scan stage to Azure and GCP template pipelines** — Wire `gitleaks detect --no-git` into `azure-pipelines.yml` and `cloudbuild.yaml` skeletons and surface status in `pipeline-status`.
8. **`[cloud check]` Surface Checkov rule IDs in `plugins/pipeline-status` tooltip** — Render failed Checkov policy IDs (`CKV_AWS_*`, `CKV_AZURE_*`, `CKV_GCP_*`) inside the component security drawer.
9. **`[cloud check]` Enforce Pod Security Standards (`restricted`) validation in template Helm dry-runs** — Add Kubernetes schema & `kubeconform` check in `tests/templates/`.
10. **`[autonomy]` Add Slack/Teams webhook notification hook on `critical` autonomy change requests** — Trigger an outbound webhook payload when a user requests elevation to `WALK` or `RUN` on a `critical` risk-tier component.

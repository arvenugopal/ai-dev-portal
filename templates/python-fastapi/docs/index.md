# Python FastAPI Golden Path

Creates a production-ready reference Python FastAPI service with:

- Application endpoints (`/healthz`, `/v1/info`) and `pytest` tests
- Hardened non-root multi-stage `Dockerfile`
- Helm chart for Kubernetes (`EKS`, `AKS`, `GKE`) + app-scoped Terraform
- Native CI/CD pipeline (`CodePipeline V2` / `Azure Pipelines` / `Cloud Build + Cloud Deploy`) embedding **Semgrep**, **Trivy/OSV-Scanner**, **Checkov**, **SBOM**, and **cosign**

> **AWS Note:** `aws` uses a CodeBuild Helm deploy stage for **EKS** because AWS CodeDeploy targets EC2, ECS, and Lambda rather than EKS. An optional `ecs-codedeploy` blue/green variant is also supplied in `skeleton/aws/`.

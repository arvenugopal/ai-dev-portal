# AWS CodeDeploy Note & ECS Blue/Green Variant

AWS CodeDeploy supports **Amazon EC2**, **Amazon ECS**, and **AWS Lambda** compute platforms; it does **not** deploy to Amazon EKS.

- **EKS Portal Target (Default):** Uses `pipelines/aws/buildspec-deploy-eks.yml` executed by an AWS CodeBuild stage inside CodePipeline V2, invoking `helm upgrade --install` with `deploy/helm/ai-dev-portal/values-aws.yaml`.
- **ECS Fargate Target (Optional Variant):** If hosting `ai-dev-portal` on ECS Fargate instead of EKS, switch the CodePipeline `DeployProd` action provider to `CodeDeployToECS` referencing `pipelines/aws/appspec.yml` for blue/green traffic shifting.

# AWS CodePipeline V2 (CodeConnections -> CodeBuild -> Manual Approval -> CodeBuild EKS Helm Deploy)
# Note: AWS CodeDeploy is used for ECS/Lambda/EC2 only; EKS deployments execute Helm via CodeBuild.
resource "aws_codepipeline" "node_service" {
  name          = "{{ values.name }}-aws-pipeline"
  pipeline_type = "V2"
  role_arn      = var.pipeline_role_arn
  artifact_store {
    location = var.artifact_bucket
    type     = "S3"
  }
  stage {
    name = "Source"
    action {
      name             = "GitHub"
      category         = "Source"
      owner            = "AWS"
      provider         = "CodeStarSourceConnection"
      version          = "1"
      output_artifacts = ["src"]
      configuration = {
        ConnectionArn    = var.codeconnection_arn
        FullRepositoryId = "sample-org/{{ values.name }}"
        BranchName       = "main"
      }
    }
  }
  stage {
    name = "BuildScan"
    action {
      name            = "NodeBuildAndScan"
      category        = "Build"
      owner           = "AWS"
      provider        = "CodeBuild"
      input_artifacts = ["src"]
      version         = "1"
      configuration = {
        ProjectName = "{{ values.name }}-build"
      }
    }
  }
  stage {
    name = "Approve"
    action {
      name     = "ProdApproval"
      category = "Approval"
      owner    = "AWS"
      provider = "Manual"
      version  = "1"
    }
  }
  stage {
    name = "DeployEKS"
    action {
      name     = "HelmDeployEKS"
      category = "Build"
      owner    = "AWS"
      provider = "CodeBuild"
      version  = "1"
      configuration = {
        ProjectName = "{{ values.name }}-eks-deploy"
      }
    }
  }
}

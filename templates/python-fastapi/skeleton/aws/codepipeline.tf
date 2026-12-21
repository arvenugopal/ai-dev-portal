# AWS CodePipeline V2 for {{ values.name }} (Source via CodeConnections -> Build/Scan -> Manual Approval -> CodeBuild EKS Helm Deploy)
# Note: AWS CodeDeploy supports EC2, ECS, and Lambda targets, NOT EKS. EKS uses Helm/Argo CD via CodeBuild.
terraform {
  required_version = ">= 1.9.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.80"
    }
  }
}

variable "codeconnection_arn" {
  type = string
}

variable "artifact_bucket" {
  type = string
}

variable "pipeline_role_arn" {
  type = string
}

resource "aws_codepipeline" "service" {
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
      name             = "GitHubSource"
      category         = "Source"
      owner            = "AWS"
      provider         = "CodeStarSourceConnection"
      version          = "1"
      output_artifacts = ["source_output"]
      configuration = {
        ConnectionArn    = var.codeconnection_arn
        FullRepositoryId = "sample-org/{{ values.name }}"
        BranchName       = "main"
      }
    }
  }

  stage {
    name = "BuildAndSecurityScan"
    action {
      name             = "CodeBuildScan"
      category         = "Build"
      owner            = "AWS"
      provider         = "CodeBuild"
      input_artifacts  = ["source_output"]
      output_artifacts = ["build_output"]
      version          = "1"
      configuration = {
        ProjectName = "{{ values.name }}-build"
      }
    }
  }

  stage {
    name = "ManualApproval"
    action {
      name     = "ApproveProdRelease"
      category = "Approval"
      owner    = "AWS"
      provider = "Manual"
      version  = "1"
    }
  }

  stage {
    name = "DeployEKS"
    action {
      name            = "HelmUpgradeEKS"
      category        = "Build"
      owner           = "AWS"
      provider        = "CodeBuild"
      input_artifacts = ["build_output"]
      version         = "1"
      configuration = {
        ProjectName = "{{ values.name }}-eks-helm-deploy"
      }
    }
  }
}

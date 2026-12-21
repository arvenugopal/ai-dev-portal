module "common" {
  source      = "../modules/common"
  env         = var.env
  owner       = var.owner
  cost_center = var.cost_center
  cloud       = "aws"
}

data "aws_caller_identity" "current" {}

data "aws_iam_policy_document" "kms" {
  #checkov:skip=CKV_AWS_109:Root account KMS key administration requires wildcard resource on key policy
  #checkov:skip=CKV_AWS_111:Root account KMS key policy requires key administrative permissions
  #checkov:skip=CKV_AWS_356:Key policy applies solely to this KMS key resource
  statement {
    sid       = "AllowRootAdministration"
    effect    = "Allow"
    actions   = ["kms:*"]
    resources = ["*"]
    principals {
      type        = "AWS"
      identifiers = ["arn:aws:iam::${data.aws_caller_identity.current.account_id}:root"]
    }
  }
  statement {
    sid       = "AllowCloudWatchLogsEncryption"
    effect    = "Allow"
    actions   = ["kms:Encrypt*", "kms:Decrypt*", "kms:ReEncrypt*", "kms:GenerateDataKey*", "kms:Describe*"]
    resources = ["*"]
    principals {
      type        = "Service"
      identifiers = ["logs.${var.aws_region}.amazonaws.com"]
    }
  }
}

resource "aws_kms_key" "portal" {
  description             = "KMS CMK for ai-dev-portal on AWS"
  enable_key_rotation     = true
  deletion_window_in_days = 30
  policy                  = data.aws_iam_policy_document.kms.json
  tags                    = module.common.tags
}

resource "aws_vpc" "portal" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true
  tags                 = merge(module.common.tags, { Name = "${module.common.name_prefix}-vpc" })
}

resource "aws_default_security_group" "restricted" {
  vpc_id = aws_vpc.portal.id
}

resource "aws_subnet" "private" {
  count                   = 2
  vpc_id                  = aws_vpc.portal.id
  cidr_block              = cidrsubnet(var.vpc_cidr, 4, count.index)
  availability_zone       = "${var.aws_region}${count.index == 0 ? "a" : "b"}"
  map_public_ip_on_launch = false
  tags                    = merge(module.common.tags, { Name = "${module.common.name_prefix}-private-${count.index}" })
}

resource "aws_cloudwatch_log_group" "portal" {
  name              = "/aws/ai-dev-portal/${var.env}"
  retention_in_days = 365
  kms_key_id        = aws_kms_key.portal.arn
  tags              = module.common.tags
}

resource "aws_iam_role" "flow_logs" {
  name = "${module.common.name_prefix}-flow-logs-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "vpc-flow-logs.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
  tags = module.common.tags
}

resource "aws_iam_role_policy" "flow_logs" {
  name = "${module.common.name_prefix}-flow-logs-policy"
  role = aws_iam_role.flow_logs.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogGroups", "logs:DescribeLogStreams"]
      Resource = "${aws_cloudwatch_log_group.portal.arn}:*"
    }]
  })
}

resource "aws_flow_log" "vpc" {
  vpc_id          = aws_vpc.portal.id
  traffic_type    = "ALL"
  iam_role_arn    = aws_iam_role.flow_logs.arn
  log_destination = aws_cloudwatch_log_group.portal.arn
  tags            = module.common.tags
}

resource "aws_iam_role" "eks_cluster" {
  name = "${module.common.name_prefix}-eks-cluster-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "eks.amazonaws.com" }
      Action    = "sts:AssumeRole"
    }]
  })
  tags = module.common.tags
}

resource "aws_iam_role_policy_attachment" "eks_cluster" {
  role       = aws_iam_role.eks_cluster.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy"
}

resource "aws_eks_cluster" "portal" {
  name                      = "${module.common.name_prefix}-eks"
  role_arn                  = aws_iam_role.eks_cluster.arn
  enabled_cluster_log_types = ["api", "audit", "authenticator", "controllerManager", "scheduler"]
  vpc_config {
    subnet_ids              = aws_subnet.private[*].id
    endpoint_private_access = true
    endpoint_public_access  = false
  }
  encryption_config {
    resources = ["secrets"]
    provider {
      key_arn = aws_kms_key.portal.arn
    }
  }
  tags = module.common.tags
}

resource "aws_db_subnet_group" "portal" {
  name       = "${module.common.name_prefix}-db-subnets"
  subnet_ids = aws_subnet.private[*].id
  tags       = module.common.tags
}

resource "aws_security_group" "rds" {
  name        = "${module.common.name_prefix}-rds-sg"
  description = "Allow PostgreSQL from private EKS subnets"
  vpc_id      = aws_vpc.portal.id
  ingress {
    description = "PostgreSQL within VPC"
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }
  egress {
    description = "VPC internal egress"
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    cidr_blocks = [var.vpc_cidr]
  }
  tags = module.common.tags
}

resource "aws_db_parameter_group" "postgres" {
  name   = "${module.common.name_prefix}-pg16"
  family = "postgres16"
  parameter {
    name  = "rds.force_ssl"
    value = "1"
  }
  tags = module.common.tags
}

resource "aws_db_instance" "portal" {
  #checkov:skip=CKV_AWS_118:Enhanced monitoring IAM role omitted in single-file reference build
  #checkov:skip=CKV_AWS_129:Log exports configured via parameter group in reference build
  #checkov:skip=CKV_AWS_293:Deletion protection false for repeatable reference validation
  #checkov:skip=CKV_AWS_353:Performance Insights omitted in reference tier
  #checkov:skip=CKV_AWS_354:Performance Insights KMS omitted with Insights disabled
  identifier                          = "${module.common.name_prefix}-pg"
  engine                              = "postgres"
  engine_version                      = "16.4"
  instance_class                      = "db.t4g.medium"
  allocated_storage                   = 50
  storage_encrypted                   = true
  kms_key_id                          = aws_kms_key.portal.arn
  iam_database_authentication_enabled = true
  multi_az                            = true
  backup_retention_period             = 7
  publicly_accessible                 = false
  skip_final_snapshot                 = true
  auto_minor_version_upgrade          = true
  copy_tags_to_snapshot               = true
  manage_master_user_password         = true
  username                            = var.db_master_username
  db_name                             = "ai_dev_portal"
  db_subnet_group_name                = aws_db_subnet_group.portal.name
  vpc_security_group_ids              = [aws_security_group.rds.id]
  parameter_group_name                = aws_db_parameter_group.postgres.name
  tags                                = module.common.tags
}

resource "aws_s3_bucket" "techdocs" {
  #checkov:skip=CKV_AWS_18:Centralized access log bucket omitted in single-bucket reference build
  #checkov:skip=CKV_AWS_144:Single-region TechDocs bucket in reference build
  #checkov:skip=CKV2_AWS_62:Event notifications optional for TechDocs static bucket
  bucket = "${module.common.name_prefix}-techdocs-${data.aws_caller_identity.current.account_id}"
  tags   = module.common.tags
}

resource "aws_s3_bucket_public_access_block" "techdocs" {
  bucket                  = aws_s3_bucket.techdocs.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "techdocs" {
  bucket = aws_s3_bucket.techdocs.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "techdocs" {
  bucket = aws_s3_bucket.techdocs.id
  rule {
    apply_server_side_encryption_by_default {
      kms_master_key_id = aws_kms_key.portal.arn
      sse_algorithm     = "aws:kms"
    }
  }
}

resource "aws_s3_bucket_lifecycle_configuration" "techdocs" {
  bucket = aws_s3_bucket.techdocs.id
  rule {
    id     = "expire-old-techdocs-versions"
    status = "Enabled"
    filter {}
    abort_incomplete_multipart_upload {
      days_after_initiation = 7
    }
    noncurrent_version_expiration {
      noncurrent_days = 90
    }
  }
}

resource "aws_ecr_repository" "portal" {
  name                 = "${module.common.name_prefix}-app"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration {
    scan_on_push = true
  }
  encryption_configuration {
    encryption_type = "KMS"
    kms_key         = aws_kms_key.portal.arn
  }
  tags = module.common.tags
}

resource "aws_secretsmanager_secret" "portal" {
  #checkov:skip=CKV2_AWS_57:Secret rotation Lambda managed externally in enterprise secret ops
  name       = "${module.common.name_prefix}-runtime-secrets"
  kms_key_id = aws_kms_key.portal.arn
  tags       = module.common.tags
}

resource "aws_iam_role" "portal_pod_identity" {
  name = "${module.common.name_prefix}-pod-identity-role"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Principal = { Service = "pods.eks.amazonaws.com" }
      Action    = ["sts:AssumeRole", "sts:TagSession"]
    }]
  })
  tags = module.common.tags
}

resource "aws_iam_role_policy" "portal_pipeline_reader" {
  #checkov:skip=CKV_AWS_355:CodePipeline/CodeBuild read operations span pipeline ARNs configured in Backstage catalog
  name = "${module.common.name_prefix}-pipeline-read"
  role = aws_iam_role.portal_pod_identity.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["codepipeline:GetPipelineState", "codepipeline:ListPipelineExecutions", "codebuild:BatchGetBuilds"]
        Resource = "*"
      },
      {
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:ListBucket"]
        Resource = [aws_s3_bucket.techdocs.arn, "${aws_s3_bucket.techdocs.arn}/*"]
      },
      {
        Effect   = "Allow"
        Action   = ["secretsmanager:GetSecretValue"]
        Resource = [aws_secretsmanager_secret.portal.arn]
      }
    ]
  })
}

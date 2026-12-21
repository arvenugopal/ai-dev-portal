output "eks_cluster_name" {
  value = aws_eks_cluster.portal.name
}

output "rds_endpoint" {
  value = aws_db_instance.portal.endpoint
}

output "techdocs_bucket" {
  value = aws_s3_bucket.techdocs.bucket
}

output "ecr_repository_url" {
  value = aws_ecr_repository.portal.repository_url
}

output "pod_identity_role_arn" {
  value = aws_iam_role.portal_pod_identity.arn
}

output "portal_tls_ingress_host" {
  value = var.domain_name
}

output "acm_certificate_arn" {
  value = var.acm_certificate_arn
}

locals {
  name_prefix = "ai-dev-portal-${var.cloud}-${var.env}"
  tags = {
    app         = "ai-dev-portal"
    env         = var.env
    owner       = var.owner
    cost_center = var.cost_center
    managed_by  = "terraform"
  }
}

output "name_prefix" {
  value = local.name_prefix
}

output "tags" {
  value = local.tags
}

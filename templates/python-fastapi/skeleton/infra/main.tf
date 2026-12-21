# App-scoped Terraform for {{ values.name }} on {{ values.cloud }}
terraform {
  required_version = ">= 1.9.0"
}

variable "service_name" {
  type    = string
  default = "{{ values.name }}"
}

variable "owner" {
  type    = string
  default = "{{ values.owner }}"
}

variable "cost_center" {
  type    = string
  default = "{{ values.costCenter }}"
}

locals {
  common_tags = {
    app         = var.service_name
    owner       = var.owner
    cost_center = var.cost_center
    cloud       = "{{ values.cloud }}"
  }
}

output "service_tags" {
  value = local.common_tags
}

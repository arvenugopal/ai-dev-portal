terraform {
  required_version = ">= 1.9.0"
}

variable "service_name" {
  type    = string
  default = "{{ values.name }}"
}

locals {
  tags = {
    app         = var.service_name
    owner       = "{{ values.owner }}"
    cost_center = "{{ values.costCenter }}"
    cloud       = "{{ values.cloud }}"
  }
}

output "tags" {
  value = local.tags
}

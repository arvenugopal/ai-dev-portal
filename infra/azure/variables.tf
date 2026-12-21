variable "azure_location" {
  type    = string
  default = "southeastasia"
}

variable "env" {
  type    = string
  default = "prod"
}

variable "owner" {
  type    = string
  default = "platform-team"
}

variable "cost_center" {
  type    = string
  default = "cc-platform-001"
}

variable "vnet_cidr" {
  type    = string
  default = "10.31.0.0/16"
}

variable "aks_oidc_issuer_url" {
  type    = string
  default = "https://oidc.prod-aks.example.org/"
}

variable "gcp_project_id" {
  type    = string
  default = "sample-gcp-project"
}

variable "gcp_region" {
  type    = string
  default = "asia-southeast1"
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

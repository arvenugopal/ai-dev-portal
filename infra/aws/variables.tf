variable "aws_region" {
  type    = string
  default = "ap-southeast-1"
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

variable "vpc_cidr" {
  type    = string
  default = "10.30.0.0/16"
}

variable "db_master_username" {
  type    = string
  default = "backstage_admin"
}

variable "domain_name" {
  type    = string
  default = "portal.example.org"
}

variable "acm_certificate_arn" {
  type    = string
  default = "arn:aws:acm:ap-southeast-1:111122223333:certificate/00000000-0000-0000-0000-000000000001"
}

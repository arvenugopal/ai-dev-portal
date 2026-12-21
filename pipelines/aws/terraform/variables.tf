variable "aws_region" {
  type    = string
  default = "ap-southeast-1"
}

variable "github_repo" {
  type    = string
  default = "arvenugopal/ai-dev-portal"
}

variable "codeconnection_arn" {
  type    = string
  default = "arn:aws:codeconnections:ap-southeast-1:111122223333:connection/sample-conn"
}

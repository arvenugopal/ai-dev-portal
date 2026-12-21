variable "env" {
  type        = string
  description = "Environment name (dev, stage, prod)"
  validation {
    condition     = contains(["dev", "stage", "prod"], var.env)
    error_message = "env must be dev, stage, or prod."
  }
}

variable "owner" {
  type        = string
  description = "Owning team slug"
}

variable "cost_center" {
  type        = string
  description = "FinOps billing cost center code"
}

variable "cloud" {
  type        = string
  description = "Target cloud identifier"
}

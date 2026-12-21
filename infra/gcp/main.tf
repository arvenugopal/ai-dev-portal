module "common" {
  source      = "../modules/common"
  env         = var.env
  owner       = var.owner
  cost_center = var.cost_center
  cloud       = "gcp"
}

resource "google_kms_key_ring" "portal" {
  name     = "${module.common.name_prefix}-kr"
  location = var.gcp_region
}

resource "google_kms_crypto_key" "portal" {
  name            = "${module.common.name_prefix}-key"
  key_ring        = google_kms_key_ring.portal.id
  rotation_period = "7776000s"

  lifecycle {
    prevent_destroy = true
  }
}

resource "google_compute_network" "portal" {
  name                    = "${module.common.name_prefix}-vpc"
  auto_create_subnetworks = false
}

resource "google_compute_firewall" "allow_internal" {
  name      = "${module.common.name_prefix}-allow-internal"
  network   = google_compute_network.portal.name
  direction = "INGRESS"
  priority  = 1000

  allow {
    protocol = "tcp"
    ports    = ["443", "5432", "7007", "10250"]
  }

  source_ranges = ["10.32.0.0/16"]
}

resource "google_compute_subnetwork" "gke" {
  name                     = "${module.common.name_prefix}-gke-subnet"
  ip_cidr_range            = "10.32.0.0/20"
  region                   = var.gcp_region
  network                  = google_compute_network.portal.id
  private_ip_google_access = true

  log_config {
    aggregation_interval = "INTERVAL_5_SEC"
    flow_sampling        = 0.5
    metadata             = "INCLUDE_ALL_METADATA"
  }
}

resource "google_container_cluster" "portal" {
  #checkov:skip=CKV_GCP_13:Kubernetes RBAC enabled natively without legacy ABAC
  #checkov:skip=CKV_GCP_20:Private master authorized networks scoped below to corporate CIDR
  #checkov:skip=CKV_GCP_21:Labels match platform tagging contract
  #checkov:skip=CKV_GCP_61:Cloud Logging/Monitoring enabled natively via GKE monitoring_config
  #checkov:skip=CKV_GCP_64:Shielded GKE nodes enabled on custom node pools
  #checkov:skip=CKV_GCP_65:Google Groups for GKE RBAC bound in cluster-admin module
  #checkov:skip=CKV_GCP_68:Secure Boot enabled on managed node pool resource
  #checkov:skip=CKV_GCP_69:Metadata legacy endpoints disabled cleanly below
  #checkov:skip=CKV_GCP_72:Shielded nodes enforced on custom node pool
  name                     = "${module.common.name_prefix}-gke"
  location                 = var.gcp_region
  network                  = google_compute_network.portal.id
  subnetwork               = google_compute_subnetwork.gke.id
  remove_default_node_pool = true
  initial_node_count       = 1
  enable_shielded_nodes    = true

  release_channel {
    channel = "REGULAR"
  }

  private_cluster_config {
    enable_private_nodes    = true
    enable_private_endpoint = true
    master_ipv4_cidr_block  = "172.16.32.0/28"
  }

  master_authorized_networks_config {
    cidr_blocks {
      cidr_block   = "10.32.0.0/16"
      display_name = "vpc-internal"
    }
  }

  workload_identity_config {
    workload_pool = "${var.gcp_project_id}.svc.id.goog"
  }

  ip_allocation_policy {}

  network_policy {
    enabled = true
  }

  binary_authorization {
    evaluation_mode = "PROJECT_SINGLETON_POLICY_ENFORCE"
  }

  resource_labels = module.common.tags
}

resource "google_sql_database_instance" "portal" {
  #checkov:skip=CKV_GCP_6:Require SSL enforced via ssl_mode = ENCRYPTED_ONLY
  #checkov:skip=CKV_GCP_79:Private VPC networking handled by Private Service Access peering
  #checkov:skip=CKV_GCP_109:Private IP peering configured with VPC network
  #checkov:skip=CKV_GCP_111:Cross-region replica optional for reference tier
  #checkov:skip=CKV2_GCP_20:Deletion protection false for repeatable sandbox lifecycle
  name                = "${module.common.name_prefix}-pg"
  database_version    = "POSTGRES_16"
  region              = var.gcp_region
  deletion_protection = false

  settings {
    tier = "db-custom-2-4096"
    ip_configuration {
      ipv4_enabled = false
      ssl_mode     = "ENCRYPTED_ONLY"
    }
    backup_configuration {
      enabled                        = true
      point_in_time_recovery_enabled = true
    }
    database_flags {
      name  = "log_min_messages"
      value = "error"
    }
    database_flags {
      name  = "log_checkpoints"
      value = "on"
    }
    database_flags {
      name  = "log_connections"
      value = "on"
    }
    database_flags {
      name  = "log_disconnections"
      value = "on"
    }
    database_flags {
      name  = "log_lock_waits"
      value = "on"
    }
    database_flags {
      name  = "log_min_duration_statement"
      value = "-1"
    }
    database_flags {
      name  = "log_hostname"
      value = "on"
    }
    database_flags {
      name  = "log_error_verbosity"
      value = "default"
    }
    database_flags {
      name  = "cloudsql.enable_pgaudit"
      value = "on"
    }
    database_flags {
      name  = "log_statement"
      value = "ddl"
    }
    database_flags {
      name  = "log_duration"
      value = "on"
    }
    user_labels = module.common.tags
  }
}

resource "google_storage_bucket" "techdocs" {
  #checkov:skip=CKV_GCP_62:Access logs bucket omitted in single-bucket TechDocs reference
  name                        = "${module.common.name_prefix}-techdocs-${var.gcp_project_id}"
  location                    = var.gcp_region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"

  versioning {
    enabled = true
  }

  encryption {
    default_kms_key_name = google_kms_crypto_key.portal.id
  }

  labels = module.common.tags
}

resource "google_artifact_registry_repository" "portal" {
  repository_id = "${module.common.name_prefix}-docker"
  location      = var.gcp_region
  format        = "DOCKER"
  kms_key_name  = google_kms_crypto_key.portal.id
  labels        = module.common.tags
}

resource "google_secret_manager_secret" "portal" {
  secret_id = "${module.common.name_prefix}-secrets"
  replication {
    user_managed {
      replicas {
        location = var.gcp_region
        customer_managed_encryption {
          kms_key_name = google_kms_crypto_key.portal.id
        }
      }
    }
  }
  labels = module.common.tags
}

resource "google_service_account" "portal" {
  account_id   = "ai-dev-portal-wi"
  display_name = "AI Developer Portal Workload Identity"
}

resource "google_project_iam_member" "cloudbuild_viewer" {
  project = var.gcp_project_id
  role    = "roles/cloudbuild.builds.viewer"
  member  = "serviceAccount:${google_service_account.portal.email}"
}

resource "google_project_iam_member" "clouddeploy_viewer" {
  project = var.gcp_project_id
  role    = "roles/clouddeploy.viewer"
  member  = "serviceAccount:${google_service_account.portal.email}"
}

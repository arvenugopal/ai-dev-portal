output "gke_cluster_name" {
  value = google_container_cluster.portal.name
}

output "cloudsql_connection_name" {
  value = google_sql_database_instance.portal.connection_name
}

output "techdocs_bucket" {
  value = google_storage_bucket.techdocs.name
}

output "artifact_registry_repo" {
  value = google_artifact_registry_repository.portal.repository_id
}

output "workload_identity_email" {
  value = google_service_account.portal.email
}

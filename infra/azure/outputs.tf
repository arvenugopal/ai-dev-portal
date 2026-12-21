output "aks_cluster_name" {
  value = azurerm_kubernetes_cluster.portal.name
}

output "acr_login_server" {
  value = azurerm_container_registry.portal.login_server
}

output "key_vault_uri" {
  value = azurerm_key_vault.portal.vault_uri
}

output "workload_identity_client_id" {
  value = azurerm_user_assigned_identity.portal.client_id
}

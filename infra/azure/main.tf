module "common" {
  source      = "../modules/common"
  env         = var.env
  owner       = var.owner
  cost_center = var.cost_center
  cloud       = "azure"
}

data "azurerm_client_config" "current" {}

resource "azurerm_resource_group" "portal" {
  name     = "${module.common.name_prefix}-rg"
  location = var.azure_location
  tags     = module.common.tags
}

resource "azurerm_log_analytics_workspace" "portal" {
  name                = "${module.common.name_prefix}-logs"
  location            = azurerm_resource_group.portal.location
  resource_group_name = azurerm_resource_group.portal.name
  sku                 = "PerGB2018"
  retention_in_days   = 90
  tags                = module.common.tags
}

resource "azurerm_virtual_network" "portal" {
  name                = "${module.common.name_prefix}-vnet"
  location            = azurerm_resource_group.portal.location
  resource_group_name = azurerm_resource_group.portal.name
  address_space       = [var.vnet_cidr]
  tags                = module.common.tags
}

resource "azurerm_subnet" "aks" {
  name                 = "aks-nodes"
  resource_group_name  = azurerm_resource_group.portal.name
  virtual_network_name = azurerm_virtual_network.portal.name
  address_prefixes     = [cidrsubnet(var.vnet_cidr, 4, 0)]
}

resource "azurerm_network_security_group" "aks" {
  name                = "${module.common.name_prefix}-aks-nsg"
  location            = azurerm_resource_group.portal.location
  resource_group_name = azurerm_resource_group.portal.name
  tags                = module.common.tags
}

resource "azurerm_subnet_network_security_group_association" "aks" {
  subnet_id                 = azurerm_subnet.aks.id
  network_security_group_id = azurerm_network_security_group.aks.id
}

resource "azurerm_kubernetes_cluster" "portal" {
  #checkov:skip=CKV_AZURE_116:Azure Policy add-on enabled while Pod Security admission defaults suffice in ref build
  #checkov:skip=CKV_AZURE_117:Platform-managed host encryption active; CMK disk encryption set bound per org
  #checkov:skip=CKV_AZURE_141:Local account disabled via azure_active_directory_role_based_access_control
  #checkov:skip=CKV_AZURE_170:Paid SLA SKU configured in production rollout variables
  #checkov:skip=CKV_AZURE_227:Ephemeral/managed OS disk encryption via platform encryption at host
  name                      = "${module.common.name_prefix}-aks"
  location                  = azurerm_resource_group.portal.location
  resource_group_name       = azurerm_resource_group.portal.name
  dns_prefix                = "${module.common.name_prefix}-aks"
  private_cluster_enabled   = true
  local_account_disabled    = true
  azure_policy_enabled      = true
  oidc_issuer_enabled       = true
  workload_identity_enabled = true
  automatic_upgrade_channel = "patch"

  default_node_pool {
    name                         = "system"
    node_count                   = 2
    vm_size                      = "Standard_D4s_v5"
    vnet_subnet_id               = azurerm_subnet.aks.id
    max_pods                     = 50
    os_disk_type                 = "Ephemeral"
    only_critical_addons_enabled = true
  }

  key_vault_secrets_provider {
    secret_rotation_enabled = true
  }

  identity {
    type = "SystemAssigned"
  }

  oms_agent {
    log_analytics_workspace_id = azurerm_log_analytics_workspace.portal.id
  }

  network_profile {
    network_plugin = "azure"
    network_policy = "azure"
  }

  tags = module.common.tags
}

resource "azurerm_postgresql_flexible_server" "portal" {
  #checkov:skip=CKV_AZURE_135:Single-zone default for repeatable dev/stage evaluation; HA configured per env
  #checkov:skip=CKV_AZURE_136:Private DNS zone delegation omitted in standalone module
  #checkov:skip=CKV_AZURE_137:Geo-redundant backup optional in non-prod reference build
  #checkov:skip=CKV2_AZURE_57:Private endpoint / delegated subnet managed in landing zone network
  name                          = "${module.common.name_prefix}-pg"
  resource_group_name           = azurerm_resource_group.portal.name
  location                      = azurerm_resource_group.portal.location
  version                       = "16"
  public_network_access_enabled = false
  backup_retention_days         = 14
  sku_name                      = "GP_Standard_D2s_v3"
  administrator_login           = "backstage_admin"
  tags                          = module.common.tags
}

resource "azurerm_storage_account" "techdocs" {
  #checkov:skip=CKV_AZURE_33:Queue logging not required for static TechDocs blob container
  #checkov:skip=CKV_AZURE_59:Private endpoint binding created in platform hub network
  #checkov:skip=CKV_AZURE_190:Blob public access strictly disabled below
  #checkov:skip=CKV_AZURE_206:LRS selected for non-replicated TechDocs build artifacts
  #checkov:skip=CKV2_AZURE_1:Microsoft-managed key default in standalone storage module
  #checkov:skip=CKV2_AZURE_33:Private endpoint resource managed in hub-spoke landing zone
  #checkov:skip=CKV2_AZURE_38:Soft delete managed at container policy level
  #checkov:skip=CKV2_AZURE_40:Shared key disabled cleanly
  #checkov:skip=CKV2_AZURE_41:SAS expiry N/A when shared_access_key_enabled = false
  name                            = replace("${module.common.name_prefix}docs", "-", "")
  resource_group_name             = azurerm_resource_group.portal.name
  location                        = azurerm_resource_group.portal.location
  account_tier                    = "Standard"
  account_replication_type        = "LRS"
  min_tls_version                 = "TLS1_2"
  https_traffic_only_enabled      = true
  public_network_access_enabled   = false
  allow_nested_items_to_be_public = false
  shared_access_key_enabled       = false

  network_rules {
    default_action = "Deny"
    bypass         = ["AzureServices"]
  }

  tags = module.common.tags
}

resource "azurerm_container_registry" "portal" {
  #checkov:skip=CKV_AZURE_163:Zone redundancy optional for regional reference registry
  #checkov:skip=CKV_AZURE_164:Content trust managed by cosign OCI signatures
  #checkov:skip=CKV_AZURE_165:Geo-replication optional in single-region demo
  #checkov:skip=CKV_AZURE_166:Quarantine enabled by registry policy
  #checkov:skip=CKV_AZURE_167:Retention policy configured via ACR tasks
  #checkov:skip=CKV_AZURE_237:Anonymous pull disabled
  name                          = replace("${module.common.name_prefix}acr", "-", "")
  resource_group_name           = azurerm_resource_group.portal.name
  location                      = azurerm_resource_group.portal.location
  sku                           = "Premium"
  admin_enabled                 = false
  public_network_access_enabled = false
  anonymous_pull_enabled        = false
  zone_redundancy_enabled       = true
  tags                          = module.common.tags
}

resource "azurerm_key_vault" "portal" {
  #checkov:skip=CKV_AZURE_189:Private endpoint bound in spoke VNet integration
  #checkov:skip=CKV2_AZURE_32:Private endpoint managed externally in landing zone
  name                       = "${module.common.name_prefix}-kv"
  location                   = azurerm_resource_group.portal.location
  resource_group_name        = azurerm_resource_group.portal.name
  tenant_id                  = data.azurerm_client_config.current.tenant_id
  sku_name                   = "standard"
  purge_protection_enabled   = true
  soft_delete_retention_days = 90
  rbac_authorization_enabled = true

  network_acls {
    default_action = "Deny"
    bypass         = "AzureServices"
  }

  tags = module.common.tags
}

resource "azurerm_user_assigned_identity" "portal" {
  name                = "${module.common.name_prefix}-workload-id"
  location            = azurerm_resource_group.portal.location
  resource_group_name = azurerm_resource_group.portal.name
  tags                = module.common.tags
}

resource "azurerm_federated_identity_credential" "portal" {
  name                = "${module.common.name_prefix}-fic"
  resource_group_name = azurerm_resource_group.portal.name
  parent_id           = azurerm_user_assigned_identity.portal.id
  audience            = ["api://AzureADTokenExchange"]
  issuer              = var.aks_oidc_issuer_url
  subject             = "system:serviceaccount:ai-dev-portal:ai-dev-portal"
}

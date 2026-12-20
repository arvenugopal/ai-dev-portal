import { AuthorizeResult, PolicyDecision, createPermission } from "@backstage/plugin-permission-common";
import { PermissionPolicy, PolicyQuery } from "@backstage/plugin-permission-node";
import { PortalRole } from "../auth/oidc";

export const portalPermissions = {
  catalogRead: createPermission({
    name: "portal.catalog.read",
    attributes: { action: "read" },
  }),
  scaffolderCreate: createPermission({
    name: "portal.scaffolder.create",
    attributes: { action: "create" },
  }),
  aiAssistantInvoke: createPermission({
    name: "portal.ai_assistant.invoke",
    attributes: { action: "create" },
  }),
  autonomyUpdateStandard: createPermission({
    name: "portal.autonomy.update",
    attributes: { action: "update" },
  }),
  autonomyApproveCritical: createPermission({
    name: "portal.autonomy.approve_critical",
    attributes: { action: "update" },
  }),
  doraMetricsRead: createPermission({
    name: "portal.dora.read",
    attributes: { action: "read" },
  }),
};

export interface PortalPolicyContext {
  groups: PortalRole[];
}

export class PortalPermissionPolicy implements PermissionPolicy {
  async handle(
    request: PolicyQuery,
    user?: { info?: { ownershipEntityRefs?: string[] } },
  ): Promise<PolicyDecision> {
    const refs = user?.info?.ownershipEntityRefs ?? [];
    const groups = refs.map((ref) => ref.replace("group:default/", "") as PortalRole);
    return this.evaluateForGroups(request.permission.name, { groups });
  }

  evaluateForGroups(
    permissionName: string,
    context: PortalPolicyContext,
  ): PolicyDecision {
    const groupSet = new Set<PortalRole>(context.groups);

    if (permissionName === portalPermissions.autonomyApproveCritical.name) {
      return groupSet.has("security-approvers")
        ? { result: AuthorizeResult.ALLOW }
        : { result: AuthorizeResult.DENY };
    }

    if (permissionName === portalPermissions.autonomyUpdateStandard.name) {
      return groupSet.has("tech-leads") ||
        groupSet.has("platform-team") ||
        groupSet.has("security-approvers")
        ? { result: AuthorizeResult.ALLOW }
        : { result: AuthorizeResult.DENY };
    }

    if (
      permissionName === portalPermissions.scaffolderCreate.name ||
      permissionName === portalPermissions.aiAssistantInvoke.name
    ) {
      return groupSet.has("developers") ||
        groupSet.has("tech-leads") ||
        groupSet.has("platform-team")
        ? { result: AuthorizeResult.ALLOW }
        : { result: AuthorizeResult.DENY };
    }

    if (
      permissionName === portalPermissions.catalogRead.name ||
      permissionName === portalPermissions.doraMetricsRead.name
    ) {
      return groupSet.size > 0
        ? { result: AuthorizeResult.ALLOW }
        : { result: AuthorizeResult.DENY };
    }

    return { result: AuthorizeResult.DENY };
  }
}

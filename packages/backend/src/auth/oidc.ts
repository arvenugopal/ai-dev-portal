import { Request, Response, NextFunction } from "express";

export type PortalRole =
  | "developers"
  | "tech-leads"
  | "platform-team"
  | "security-approvers"
  | "engineering-leaders";

export interface PortalIdentity {
  userRef: string;
  displayName: string;
  provider: "github" | "microsoft" | "google" | "mock";
  groups: PortalRole[];
}

export interface OidcProviderSummary {
  provider: "github" | "microsoft" | "google" | "mock";
  configured: boolean;
  issuerHint: string;
}

const VALID_GROUPS = new Set<PortalRole>([
  "developers",
  "tech-leads",
  "platform-team",
  "security-approvers",
  "engineering-leaders",
]);

export function listConfiguredOidcProviders(): OidcProviderSummary[] {
  return [
    {
      provider: "github",
      configured: Boolean(process.env.GITHUB_CLIENT_ID),
      issuerHint: "https://github.com/login/oauth",
    },
    {
      provider: "microsoft",
      configured: Boolean(process.env.ENTRA_CLIENT_ID && process.env.ENTRA_TENANT_ID),
      issuerHint: `https://login.microsoftonline.com/${process.env.ENTRA_TENANT_ID ?? "common"}/v2.0`,
    },
    {
      provider: "google",
      configured: Boolean(process.env.GOOGLE_CLIENT_ID),
      issuerHint: "https://accounts.google.com",
    },
    {
      provider: "mock",
      configured: true,
      issuerHint: "http://localhost:7007/api/auth/mock",
    },
  ];
}

export function resolveRequestIdentity(req: Request): PortalIdentity {
  const rawUser = req.header("x-portal-user")?.trim();
  const rawGroups = req.header("x-portal-groups")?.trim();
  const rawProvider = req.header("x-portal-provider")?.trim();

  if (rawUser) {
    const parsedGroups = (rawGroups ?? "developers")
      .split(",")
      .map((g) => g.trim() as PortalRole)
      .filter((g) => VALID_GROUPS.has(g));
    return {
      userRef: rawUser.startsWith("user:") ? rawUser : `user:default/${rawUser}`,
      displayName: rawUser,
      provider:
        rawProvider === "github" || rawProvider === "microsoft" || rawProvider === "google"
          ? rawProvider
          : "mock",
      groups: parsedGroups.length > 0 ? parsedGroups : ["developers"],
    };
  }

  return {
    userRef: "user:default/lead-sam",
    displayName: "Sam Patel (Offline Demo Lead)",
    provider: "mock",
    groups: ["developers", "tech-leads", "platform-team", "security-approvers"],
  };
}

export function attachIdentityMiddleware(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  res.locals.portalIdentity = resolveRequestIdentity(req);
  next();
}

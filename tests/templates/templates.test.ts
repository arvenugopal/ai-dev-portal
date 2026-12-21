import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";
import { createPortalApp } from "../../packages/backend/src/app";

const ROOT = path.resolve(__dirname, "../..");
const TEMPLATES = ["python-fastapi", "java-spring", "node-express"] as const;
const CLOUDS = ["aws", "azure", "gcp"] as const;

describe("Milestone 3: Golden-Path Scaffolder Templates Dry-Run Suite", () => {
  test.each(TEMPLATES)("template.yaml and TechDocs exist and parse cleanly for %s", (tpl) => {
    const tplYamlPath = path.join(ROOT, "templates", tpl, "template.yaml");
    const docsPath = path.join(ROOT, "templates", tpl, "docs/index.md");
    expect(fs.existsSync(tplYamlPath)).toBe(true);
    expect(fs.existsSync(docsPath)).toBe(true);

    const parsed = yaml.load(fs.readFileSync(tplYamlPath, "utf8")) as {
      kind: string;
      metadata: { name: string };
    };
    expect(parsed.kind).toBe("Template");
    expect(parsed.metadata.name).toBe(tpl);
  });

  test("renders all 9 template x cloud combinations with valid YAML, security scans, and native CI/CD", async () => {
    const runtime = await createPortalApp({ sqlitePath: ":memory:" });
    try {
      for (const template of TEMPLATES) {
        for (const cloud of CLOUDS) {
          const files = runtime.scaffolder.renderTemplateSkeleton({
            name: `dryrun-${template}-${cloud}`,
            description: `Dry run ${template} on ${cloud}`,
            template,
            cloud,
            awsDeployTarget: "eks-helm",
            owner: "platform-team",
            costCenter: "cc-dryrun-01",
            autonomyMode: "WALK",
            riskTier: "medium",
          });

          const byPath = new Map(files.map((f) => [f.path, f.content]));
          const catalogYaml = byPath.get("catalog-info.yaml");
          expect(catalogYaml).toBeDefined();
          const parsedCatalog = yaml.load(catalogYaml as string) as {
            kind: string;
            metadata: { name: string; annotations: Record<string, string> };
          };
          expect(parsedCatalog.kind).toBe("Component");
          expect(parsedCatalog.metadata.name).toBe(`dryrun-${template}-${cloud}`);
          expect(parsedCatalog.metadata.annotations["cloud-control-plane.io/cloud"]).toBe(cloud);

          expect(byPath.get("chart/Chart.yaml")).toBeDefined();
          expect(byPath.get("chart/templates/deployment.yaml")).toContain("runAsNonRoot: true");
          expect(byPath.get("infra/main.tf")).toContain(`dryrun-${template}-${cloud}`);

          if (cloud === "aws") {
            const buildspec = byPath.get("aws/buildspec.yml") ?? "";
            const pipelineTf = byPath.get("aws/codepipeline.tf") ?? "";
            expect(buildspec).toContain("semgrep");
            expect(buildspec).toContain("trivy");
            expect(buildspec).toContain("checkov");
            expect(buildspec).toContain("spdx-json");
            expect(buildspec).toContain("cosign sign");
            expect(pipelineTf).toContain("CodeStarSourceConnection");
            expect(pipelineTf).not.toContain("CodeCommit");
          } else if (cloud === "azure") {
            const azYaml = byPath.get("azure/azure-pipelines.yml") ?? "";
            expect(yaml.load(azYaml)).toBeTruthy();
            expect(azYaml).toContain("semgrep");
            expect(azYaml).toContain("checkov");
            expect(azYaml).toContain("cosign sign");
            expect(azYaml).toContain("wif-aks-service-connection");
          } else {
            const cbYaml = byPath.get("gcp/cloudbuild.yaml") ?? "";
            const cdYaml = byPath.get("gcp/clouddeploy.yaml") ?? "";
            const skYaml = byPath.get("gcp/skaffold.yaml") ?? "";
            expect(yaml.load(cbYaml)).toBeTruthy();
            expect(yaml.loadAll(cdYaml).length).toBeGreaterThanOrEqual(4);
            expect(yaml.load(skYaml)).toBeTruthy();
            expect(cbYaml).toContain("semgrep");
            expect(cbYaml).toContain("checkov");
            expect(cbYaml).toContain("cosign sign");
            expect(cdYaml).toContain("requireApproval: true");
          }
        }
      }
    } finally {
      await runtime.close();
    }
  });
});

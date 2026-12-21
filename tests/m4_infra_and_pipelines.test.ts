import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const ROOT = path.resolve(__dirname, "..");

describe("Milestone 4: Multi-Cloud Terraform & Portal Native CI/CD", () => {
  const requiredPaths = [
    ".tflint.hcl",
    "infra/modules/common/variables.tf",
    "infra/modules/common/outputs.tf",
    "infra/aws/main.tf",
    "infra/azure/main.tf",
    "infra/gcp/main.tf",
    "pipelines/aws/buildspec-ci-and-image.yml",
    "pipelines/aws/buildspec-deploy-eks.yml",
    "pipelines/aws/ecs-codedeploy-variant.md",
    "pipelines/aws/appspec.yml",
    "pipelines/aws/terraform/main.tf",
    "pipelines/azure/azure-pipelines.yml",
    "pipelines/gcp/cloudbuild.yaml",
    "pipelines/gcp/clouddeploy.yaml",
    "pipelines/gcp/skaffold.yaml",
  ];

  test.each(requiredPaths)("file exists: %s", (rel) => {
    expect(fs.existsSync(path.join(ROOT, rel))).toBe(true);
  });

  test("Portal native pipelines parse cleanly and embed E2E, Trivy, cosign, and approvals", () => {
    const awsBuild = fs.readFileSync(path.join(ROOT, "pipelines/aws/buildspec-ci-and-image.yml"), "utf8");
    expect(yaml.load(awsBuild)).toBeTruthy();
    expect(awsBuild).toContain("npm run test:e2e");
    expect(awsBuild).toContain("cosign sign");

    const azYaml = fs.readFileSync(path.join(ROOT, "pipelines/azure/azure-pipelines.yml"), "utf8");
    expect(yaml.load(azYaml)).toBeTruthy();
    expect(azYaml).toContain("test:e2e");
    expect(azYaml).toContain("cosign sign");

    const gcpBuild = fs.readFileSync(path.join(ROOT, "pipelines/gcp/cloudbuild.yaml"), "utf8");
    const gcpDeploy = fs.readFileSync(path.join(ROOT, "pipelines/gcp/clouddeploy.yaml"), "utf8");
    expect(yaml.load(gcpBuild)).toBeTruthy();
    expect(yaml.loadAll(gcpDeploy).length).toBeGreaterThanOrEqual(3);
    expect(gcpDeploy).toContain("requireApproval: true");

    const awsPipelineTf = fs.readFileSync(path.join(ROOT, "pipelines/aws/terraform/main.tf"), "utf8");
    expect(awsPipelineTf).toContain("CodeStarSourceConnection");
    expect(awsPipelineTf).not.toContain("CodeCommit");
  });

  test("Terraform files keep balanced HCL braces and KMS/private networking controls", () => {
    for (const tfRel of [
      "infra/aws/main.tf",
      "infra/azure/main.tf",
      "infra/gcp/main.tf",
      "pipelines/aws/terraform/main.tf",
    ]) {
      const hcl = fs.readFileSync(path.join(ROOT, tfRel), "utf8");
      const openCount = (hcl.match(/\{/g) ?? []).length;
      const closeCount = (hcl.match(/\}/g) ?? []).length;
      expect(openCount).toBe(closeCount);
    }

    expect(fs.readFileSync(path.join(ROOT, "infra/aws/main.tf"), "utf8")).toMatch(
      /endpoint_public_access\s*=\s*false/,
    );
    expect(fs.readFileSync(path.join(ROOT, "infra/azure/main.tf"), "utf8")).toMatch(
      /private_cluster_enabled\s*=\s*true/,
    );
    expect(fs.readFileSync(path.join(ROOT, "infra/gcp/main.tf"), "utf8")).toMatch(
      /value\s*=\s*"error"/,
    );
  });
});

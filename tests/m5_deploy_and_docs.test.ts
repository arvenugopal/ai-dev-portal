import fs from "node:fs";
import path from "node:path";
import yaml from "js-yaml";

const ROOT = path.resolve(__dirname, "..");

describe("Milestone 5: Helm Chart, Compose, Playwright E2E, README & CI", () => {
  const requiredFiles = [
    "Dockerfile",
    "README.md",
    "playwright.config.ts",
    "tests/e2e/portal.spec.ts",
    "deploy/docker-compose.yml",
    "deploy/helm/ai-dev-portal/Chart.yaml",
    "deploy/helm/ai-dev-portal/values.yaml",
    "deploy/helm/ai-dev-portal/values-aws.yaml",
    "deploy/helm/ai-dev-portal/values-azure.yaml",
    "deploy/helm/ai-dev-portal/values-gcp.yaml",
    ".github/workflows/ci.yml",
  ];

  test.each(requiredFiles)("deliverable exists: %s", (rel) => {
    expect(fs.existsSync(path.join(ROOT, rel))).toBe(true);
  });

  test("README opens with Product Statement and Objective", () => {
    const readme = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
    for (const marker of [
      "What it is:",
      "Problem it solves:",
      "Who uses it:",
      "What it does:",
      "Outcomes to measure:",
      "Out of scope:",
      "## Objective",
    ]) {
      expect(readme).toContain(marker);
    }
  });

  test("Docker Compose, Helm values, and CI workflow parse as valid YAML", () => {
    for (const rel of [
      "deploy/docker-compose.yml",
      "deploy/helm/ai-dev-portal/Chart.yaml",
      "deploy/helm/ai-dev-portal/values.yaml",
      "deploy/helm/ai-dev-portal/values-aws.yaml",
      "deploy/helm/ai-dev-portal/values-azure.yaml",
      "deploy/helm/ai-dev-portal/values-gcp.yaml",
      ".github/workflows/ci.yml",
    ]) {
      const parsed = yaml.load(fs.readFileSync(path.join(ROOT, rel), "utf8"));
      expect(parsed).toBeTruthy();
    }
  });
});

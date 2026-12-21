import { expect, test } from "@playwright/test";

test("end-to-end portal flow: catalog, AI assistant, autonomy, DORA, TechDocs, and create service on GCP", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Software Catalog" })).toBeVisible();

  // Verify seeded multi-cloud services appear in table
  await expect(page.locator("#catalog-rows")).toContainText("payments-ledger-api");
  await expect(page.locator("#catalog-rows")).toContainText("customer-onboarding-svc");
  await expect(page.locator("#catalog-rows")).toContainText("fraud-scoring-worker");

  // Invoke AI Engineering Assistant and accept suggestion
  await page.getByRole("button", { name: "Explain Service" }).click();
  await expect(page.locator("#ai-result")).toContainText("model: portal-fast");
  await page.getByRole("button", { name: "Accept Suggestion" }).click();
  await expect(page.locator("#ai-result")).toContainText("Feedback recorded");

  // Switch to Create Service and scaffold a GCP Python FastAPI microservice
  await page.locator('nav.tabs button[data-tab="create"]').click();
  await page.fill("#svc-name", "e2e-gcp-billing");
  await page.selectOption("#svc-template", "python-fastapi");
  await page.selectOption("#svc-cloud", "gcp");
  await page.getByRole("button", { name: "Scaffold Service & Native Pipeline" }).click();

  await expect(page.locator("#create-output")).toContainText(
    "Scaffolded component:default/e2e-gcp-billing",
  );
  await expect(page.locator("#create-output")).toContainText("gcp/cloudbuild.yaml");
  await expect(page.locator("#create-output")).toContainText("gcp/clouddeploy.yaml");
  await expect(page.locator("#create-output")).toContainText("gcp/skaffold.yaml");

  // Confirm new service appears live in the Software Catalog
  await page.locator('nav.tabs button[data-tab="catalog"]').click();
  await expect(page.locator("#catalog-rows")).toContainText("e2e-gcp-billing");

  // Verify DORA & AI Metrics tab
  await page.locator('nav.tabs button[data-tab="dora"]').click();
  await expect(page.locator("#dora-summary")).toContainText("AI Acceptance Rate:");

  // Verify TechDocs tab loads ARCHITECTURE.md
  await page.locator('nav.tabs button[data-tab="docs"]').click();
  await expect(page.locator("#docs-content")).toContainText("Product Statement");
});

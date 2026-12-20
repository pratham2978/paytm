import { test, expect } from "@playwright/test";
import { login, expectNoApplicationError } from "./helpers.js";

test.describe("Customer workflow", () => {
  test("customer can log in and access claims", async ({ page }) => {
    await login(page, "customer@saathi.demo", "SaathiDemo@2026");
    await expect(page).not.toHaveURL(/login/i);
    await expectNoApplicationError(page);
  });

  test("customer can access the demo claim", async ({ page }) => {
    await login(page, "customer@saathi.demo", "SaathiDemo@2026");
    await expect(page.getByText("SAATHI-DEMO-001")).toBeVisible({ timeout: 15000 });
    await expectNoApplicationError(page);
  });

  test("customer can open demo claim and view assistant", async ({ page }) => {
    await login(page, "customer@saathi.demo", "SaathiDemo@2026");
    await expect(page.getByText("SAATHI-DEMO-001")).toBeVisible({ timeout: 15000 });
    await page.getByRole("link", { name: /open/i }).first().click();
    await expect(page.getByText(/Saathi Assistant/i)).toBeVisible({ timeout: 15000 });
    await expectNoApplicationError(page);
  });
});

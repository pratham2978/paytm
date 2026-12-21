import { test, expect } from "@playwright/test";
import { login, expectNoApplicationError } from "./helpers.js";

test.describe("Admin workflow", () => {
  test("admin can log in and access audit interface", async ({ page }) => {
    await login(page, "admin@saathi.demo", "SaathiDemo@2026");
    await expect(page.getByRole("link", { name: /audit chain/i })).toBeVisible({ timeout: 15000 });
    await page.getByRole("link", { name: /audit chain/i }).click();
    await expect(page.getByText(/SHA-256 Audit chain/i)).toBeVisible({ timeout: 15000 });
    await expectNoApplicationError(page);
  });
});

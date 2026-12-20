import { test, expect } from "@playwright/test";
import { login, expectNoApplicationError } from "./helpers.js";

test.describe("Agent workflow", () => {
  test("agent can log in", async ({ page }) => {
    await login(page, "agent@saathi.demo", "SaathiDemo@2026");
    await expect(page).not.toHaveURL(/login/i);
    await expectNoApplicationError(page);
  });

  test("agent can access operations dashboard", async ({ page }) => {
    await login(page, "agent@saathi.demo", "SaathiDemo@2026");
    await expect(page.getByText(/operations dashboard/i)).toBeVisible({ timeout: 15000 });
    await expectNoApplicationError(page);
  });
});

import { expect } from "@playwright/test";

export async function login(page, email, password) {
  await page.goto("/app.html");

  const emailInput = page.locator('input[type="email"]');
  const passwordInput = page.locator('input[type="password"]');

  await emailInput.fill(email);
  await passwordInput.fill(password);

  await page.getByRole("button", { name: /login|sign in/i }).click();
}

export async function expectNoApplicationError(page) {
  await expect(page.getByText(/internal server error/i)).toHaveCount(0);
  await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
}

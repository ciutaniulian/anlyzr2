import { expect, test } from "@playwright/test";

test("first-use journey, project navigation, validation, and command palette", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Find the assumptions/i })).toBeVisible();

  await page.goto("/projects/proj-b2b");
  await expect(page).toHaveURL(/\/projects\/proj-b2b$/);
  await page.getByRole("button", { name: "Validate" }).click();
  await expect(page.getByRole("heading", { name: "Validation router" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prospect validation workspace" })).toBeVisible();
  await page.getByRole("button", { name: /Approve ready batch/i }).click();
  await expect(page.getByText(/Mock batch approved/i)).toBeVisible();

  await page.keyboard.press("Control+K");
  await expect(page.getByRole("dialog", { name: /Command palette/i })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /Command palette/i })).toBeHidden();
});

test("responsive shell has no horizontal overflow", async ({ page }) => {
  await page.goto("/projects/proj-weak/diagnosis");
  await expect(page.getByRole("heading", { name: /AI meeting memory/i })).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

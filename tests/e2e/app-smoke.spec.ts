import { expect, test } from "@playwright/test";

test("complete MVP flow: idea creation -> research -> evidence -> validation -> decision", async ({ page }) => {
  // 1. Create Idea
  await page.goto("/projects");
  await page.locator(".project-list-header").getByRole("button", { name: /New idea/i }).click({ force: true });
  await expect(page.getByRole("heading", { name: /Analyze an idea/i })).toBeVisible();
  
  await page.getByLabel(/Business idea/i).fill("AI invoice reconciliation software for construction sub-contractors");
  await page.getByLabel(/Target customer/i).fill("Commercial construction controllers");
  await page.getByRole("button", { name: /Analyze this idea/i }).click({ force: true });

  // 2. Project Overview & Decision Center
  await expect(page).toHaveURL(/\/projects\/proj-/);
  await expect(page.getByText(/VERDICT:/i)).toBeVisible();
  await expect(page.getByRole("heading", { name: /Hypothesis/i })).toBeVisible();

  // 3. P0 Data Isolation check: Must not contain roommate finder risks or landing pages
  await expect(page.getByText(/profile completion/i)).toBeHidden();
  await expect(page.getByText(/housing portal/i)).toBeHidden();

  // 4. Research
  await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Research" }).click();
  await expect(page.getByRole("heading", { name: /Market/i })).toBeVisible();

  // 5. Evidence
  await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Evidence" }).click();
  await expect(page.getByRole("heading", { name: /Claims & evidence/i })).toBeVisible();

  // 6. Validate
  await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Validate" }).click();
  await expect(page.getByRole("heading", { name: "Strategy" })).toBeVisible();




  // 7. Command palette
  await page.keyboard.press("Control+K");
  await expect(page.getByRole("dialog", { name: /Command palette/i })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: /Command palette/i })).toBeHidden();
});

test("responsive shell on mobile (390px) has no horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/projects/proj-b2b");
  await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflow).toBe(false);
});

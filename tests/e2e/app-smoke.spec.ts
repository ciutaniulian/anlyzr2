import { expect, test } from "@playwright/test";

test("complete MVP flow: idea creation -> initial preview -> project -> next best action", async ({ page }) => {
  test.setTimeout(60_000);
  // 1. Create Idea from root product entry
  await page.goto("/landing");
  await expect(page.getByRole("heading", { name: /What business idea do you want to validate\?/i })).toBeVisible();

  await page.getByLabel(/Describe the business idea/i).fill("AI invoice reconciliation software for construction sub-contractors");
  await page.getByLabel(/Target Customer/i).fill("Commercial construction controllers");
  await page.getByRole("button", { name: /Start validation/i }).click({ force: true });

  // 2. Initial Temporary Validation Preview
  await expect(page.getByText(/Inferred \/ Synthetic Analysis/i)).toBeVisible();
  await expect(page.getByText(/Primary Hypothesis/i)).toBeVisible();

  await page.getByRole("button", { name: /Continue validation/i }).click({ force: true });
  await expect(page).toHaveURL(/\/register/);

  await page.getByRole("textbox", { name: "Full name" }).fill("Smoke Test Founder");
  await page.getByRole("textbox", { name: "Email address" }).fill(`smoke-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("test-password-123");
  await page.getByRole("button", { name: /Create account/i }).click();

  // 3. Project Overview & NEXT BEST ACTION
  await expect(page).toHaveURL(/\/projects\/proj-/);
  await expect(page.getByText(/NEXT BEST ACTION/i)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole("heading", { name: /Active Hypothesis/i })).toBeVisible();

  // 3. P0 Data Isolation check: Must not contain roommate finder risks or landing pages
  await expect(page.getByText(/profile completion/i)).toBeHidden();
  await expect(page.getByText(/housing portal/i)).toBeHidden();

  // 4. Research
  await page.getByRole("navigation", { name: "Lifecycle stages" }).getByRole("button", { name: "2. Discovery" }).click();
  await page.getByRole("combobox", { name: "More tools in Evidence & Market Discovery" }).selectOption("research");
  await expect(page.getByRole("heading", { name: /Market/i })).toBeVisible();

  // 5. Evidence
  await page.getByRole("combobox", { name: "More tools in Evidence & Market Discovery" }).selectOption("evidence");
  await expect(page.getByRole("heading", { name: /Claims & evidence/i })).toBeVisible();

  // 6. Validate
  await page.getByRole("navigation", { name: "Lifecycle stages" }).getByRole("button", { name: "3. Validation" }).click();
  await page.getByRole("combobox", { name: "More tools in Validation & Experiments" }).selectOption("validate");
  await expect(page).toHaveURL(/\/projects\/proj-[^/]+\/validate/);
  await expect(page.getByRole("navigation", { name: "Validation workflow" }).getByRole("button", { name: "1. Configure test" })).toBeVisible();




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

test("single keypress 1-7 navigates project tabs", async ({ page }) => {
  await page.goto("/projects/proj-b2b");
  await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();
  await page.locator("body").click();

  await page.keyboard.press("2");
  await expect(page).toHaveURL(/\/projects\/proj-b2b\/research/);

  await page.keyboard.press("3");
  await expect(page).toHaveURL(/\/projects\/proj-b2b\/evidence/);

  await page.keyboard.press("7");
  await expect(page).toHaveURL(/\/projects\/proj-b2b\/history/);
});

test("autonomous validation preview persists a mock result and branch", async ({ page }) => {
  await page.goto("/projects/proj-b2b");
  await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();

  await page.getByRole("button", { name: /Run autonomous validation/i }).click({ force: true });
  await expect(page.getByRole("dialog", { name: /Autonomous validation preview/i })).toBeVisible();
  await page.getByLabel("Goal").selectOption("find_strongest_positioning");
  await page.getByLabel("Maximum iterations").selectOption("3");
  await page.getByLabel("Constraints").fill("B2B only; Europe first");
  await page.getByRole("button", { name: /Start mock run/i }).click({ force: true });

  await expect(page.getByLabel("Latest autonomous run")).toContainText("Board conclusion");
  await expect(page.getByLabel("Latest autonomous run")).toContainText("Demand test for a paid offer");
  await expect(page.getByText(/Evidence status: unverified mock analysis/i)).toBeVisible();

  await page.getByRole("button", { name: /Inspect suggested branch/i }).click({ force: true });
  await expect(page).toHaveURL(/\/projects\/proj-b2b\/branches/);
  await expect(page.getByText(/Narrower ICP validation branch/i)).toBeVisible();

  await page.getByRole("navigation", { name: "Lifecycle stages" }).getByRole("button", { name: "2. Discovery" }).click();
  await page.getByRole("combobox", { name: "More tools in Evidence & Market Discovery" }).selectOption("research");
  await page.getByRole("navigation", { name: "Lifecycle stages" }).getByRole("button", { name: "1. Strategy" }).click();
  await expect(page.getByLabel("Latest autonomous run")).toContainText("Willingness to pay");
});

# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: app-smoke.spec.ts >> complete MVP flow: idea creation -> research -> evidence -> validation -> decision
- Location: tests\e2e\app-smoke.spec.ts:3:1

# Error details

```
Test timeout of 30000ms exceeded.
```

```
Error: locator.click: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('.project-list-header').getByRole('button', { name: /New idea/i })

```

# Page snapshot

```yaml
- generic [ref=e4]:
  - generic [ref=e5]:
    - heading "Sign in to Analyzr" [level=1] [ref=e10]
    - paragraph [ref=e11]: Validate business assumptions before building.
  - generic [ref=e12]:
    - generic [ref=e13]:
      - generic [ref=e14]: Email Address
      - textbox "Email Address" [ref=e19]:
        - /placeholder: founder@example.com
        - text: alex@analyzr.dev
    - generic [ref=e20]:
      - generic [ref=e21]:
        - generic [ref=e22]: Password
        - button "Password demo-password-123" [ref=e23] [cursor=pointer]: Forgot password?
      - textbox "••••••••••••" [ref=e28]: demo-password-123
    - button "Sign in" [ref=e29] [cursor=pointer]
  - generic [ref=e33]:
    - text: Don't have an account?
    - button "Sign up" [ref=e34] [cursor=pointer]
```

# Test source

```ts
  1  | import { expect, test } from "@playwright/test";
  2  | 
  3  | test("complete MVP flow: idea creation -> research -> evidence -> validation -> decision", async ({ page }) => {
  4  |   // 1. Create Idea
  5  |   await page.goto("/projects");
> 6  |   await page.locator(".project-list-header").getByRole("button", { name: /New idea/i }).click({ force: true });
     |                                                                                         ^ Error: locator.click: Test timeout of 30000ms exceeded.
  7  |   await expect(page.getByRole("heading", { name: /Analyze an idea/i })).toBeVisible();
  8  |   
  9  |   await page.getByLabel(/Business idea/i).fill("AI invoice reconciliation software for construction sub-contractors");
  10 |   await page.getByLabel(/Target customer/i).fill("Commercial construction controllers");
  11 |   await page.getByRole("button", { name: /Analyze this idea/i }).click({ force: true });
  12 | 
  13 |   // 2. Project Overview & Decision Center
  14 |   await expect(page).toHaveURL(/\/projects\/proj-/);
  15 |   await expect(page.getByText(/VERDICT:/i)).toBeVisible();
  16 |   await expect(page.getByRole("heading", { name: /Hypothesis/i })).toBeVisible();
  17 | 
  18 |   // 3. P0 Data Isolation check: Must not contain roommate finder risks or landing pages
  19 |   await expect(page.getByText(/profile completion/i)).toBeHidden();
  20 |   await expect(page.getByText(/housing portal/i)).toBeHidden();
  21 | 
  22 |   // 4. Research
  23 |   await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Research" }).click();
  24 |   await expect(page.getByRole("heading", { name: /Market/i })).toBeVisible();
  25 | 
  26 |   // 5. Evidence
  27 |   await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Evidence" }).click();
  28 |   await expect(page.getByRole("heading", { name: /Claims & evidence/i })).toBeVisible();
  29 | 
  30 |   // 6. Validate
  31 |   await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Validate" }).click();
  32 |   await expect(page.getByRole("heading", { name: "Strategy" })).toBeVisible();
  33 | 
  34 | 
  35 | 
  36 | 
  37 |   // 7. Command palette
  38 |   await page.keyboard.press("Control+K");
  39 |   await expect(page.getByRole("dialog", { name: /Command palette/i })).toBeVisible();
  40 |   await page.keyboard.press("Escape");
  41 |   await expect(page.getByRole("dialog", { name: /Command palette/i })).toBeHidden();
  42 | });
  43 | 
  44 | test("responsive shell on mobile (390px) has no horizontal overflow", async ({ page }) => {
  45 |   await page.setViewportSize({ width: 390, height: 844 });
  46 |   await page.goto("/projects/proj-b2b");
  47 |   await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();
  48 | 
  49 |   const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  50 |   expect(overflow).toBe(false);
  51 | });
  52 | 
  53 | test("single keypress 1-7 navigates project tabs", async ({ page }) => {
  54 |   await page.goto("/projects/proj-b2b");
  55 |   await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();
  56 |   await page.locator("body").click();
  57 | 
  58 |   await page.keyboard.press("2");
  59 |   await expect(page).toHaveURL(/\/projects\/proj-b2b\/research/);
  60 | 
  61 |   await page.keyboard.press("3");
  62 |   await expect(page).toHaveURL(/\/projects\/proj-b2b\/evidence/);
  63 | 
  64 |   await page.keyboard.press("7");
  65 |   await expect(page).toHaveURL(/\/projects\/proj-b2b\/history/);
  66 | });
  67 | 
  68 | test("autonomous validation preview persists a mock result and branch", async ({ page }) => {
  69 |   await page.goto("/projects/proj-b2b");
  70 |   await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();
  71 | 
  72 |   await page.getByRole("button", { name: /Run autonomous validation/i }).click({ force: true });
  73 |   await expect(page.getByRole("dialog", { name: /Autonomous validation preview/i })).toBeVisible();
  74 |   await page.getByLabel("Goal").selectOption("find_strongest_positioning");
  75 |   await page.getByLabel("Maximum iterations").selectOption("3");
  76 |   await page.getByLabel("Constraints").fill("B2B only; Europe first");
  77 |   await page.getByRole("button", { name: /Start mock run/i }).click({ force: true });
  78 | 
  79 |   await expect(page.getByLabel("Latest autonomous run")).toContainText("Recommended direction");
  80 |   await expect(page.getByLabel("Latest autonomous run")).toContainText("Demand test for a paid offer");
  81 |   await expect(page.getByText(/Evidence status: unverified mock analysis/i)).toBeVisible();
  82 | 
  83 |   await page.getByRole("button", { name: /Inspect suggested branch/i }).click({ force: true });
  84 |   await expect(page).toHaveURL(/\/projects\/proj-b2b\/branches/);
  85 |   await expect(page.getByText(/Narrower ICP validation branch/i)).toBeVisible();
  86 | 
  87 |   await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Research" }).click();
  88 |   await page.getByRole("navigation", { name: "Project sections" }).getByRole("button", { name: "Overview" }).click();
  89 |   await expect(page.getByLabel("Latest autonomous run")).toContainText("Willingness to pay");
  90 | });
  91 | 
```
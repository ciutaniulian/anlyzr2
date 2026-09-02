# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: overlays-audit.spec.ts >> Global Overlay / Modal / Dialog Audit & Layering >> evidence drawer covers viewport, dims sidebar, and locks scroll
- Location: tests\e2e\overlays-audit.spec.ts:74:3

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: /Claims & evidence/i })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('heading', { name: /Claims & evidence/i })

```

```yaml
- heading "Sign in to Analyzr" [level=1]
- paragraph: Validate business assumptions before building.
- text: Email Address
- textbox "Email Address":
  - /placeholder: founder@example.com
  - text: alex@analyzr.dev
- text: Password
- button "Password demo-password-123": Forgot password?
- textbox "••••••••••••": demo-password-123
- button "Sign in"
- text: Don't have an account?
- button "Sign up"
```

# Test source

```ts
  1   | import { expect, test } from "@playwright/test";
  2   | 
  3   | test.describe("Global Overlay / Modal / Dialog Audit & Layering", () => {
  4   |   test("subscription modal covers entire viewport, dims sidebar, locks scroll, and closes with Escape", async ({ page }) => {
  5   |     await page.goto("/settings");
  6   |     await expect(page.getByRole("heading", { name: /Settings & Subscription/i })).toBeVisible();
  7   | 
  8   |     // Verify initial body scroll state is unlocked
  9   |     const initialOverflow = await page.evaluate(() => document.body.style.overflow);
  10  |     expect(initialOverflow).toBe("");
  11  | 
  12  |     // Open Subscription Checkout modal
  13  |     await page.getByRole("button", { name: /Upgrade Plan/i }).click();
  14  | 
  15  |     // Verify modal is visible
  16  |     const dialog = page.getByRole("dialog", { name: /Upgrade your validation capacity/i });
  17  |     await expect(dialog).toBeVisible();
  18  | 
  19  |     // Verify backdrop covers the entire viewport (0,0 to viewport bounds)
  20  |     const viewport = page.viewportSize();
  21  |     expect(viewport).not.toBeNull();
  22  | 
  23  |     const backdrop = page.locator(".modal-backdrop");
  24  |     await expect(backdrop).toBeVisible();
  25  |     const box = await backdrop.boundingBox();
  26  |     expect(box).not.toBeNull();
  27  |     expect(box!.x).toBe(0);
  28  |     expect(box!.y).toBe(0);
  29  |     expect(box!.width).toBeGreaterThanOrEqual(viewport!.width - 1);
  30  |     expect(box!.height).toBeGreaterThanOrEqual(viewport!.height - 1);
  31  | 
  32  |     // Verify body scroll is locked
  33  |     const lockedOverflow = await page.evaluate(() => document.body.style.overflow);
  34  |     expect(lockedOverflow).toBe("hidden");
  35  | 
  36  |     // Close via Escape key
  37  |     await page.keyboard.press("Escape");
  38  |     await expect(dialog).toBeHidden();
  39  | 
  40  |     // Verify body scroll is restored
  41  |     await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  42  |   });
  43  | 
  44  |   test("subscription modal at 1366x768 and 390px viewports stays within screen without clipping", async ({ page }) => {
  45  |     // 1. Test 1366x768
  46  |     await page.setViewportSize({ width: 1366, height: 768 });
  47  |     await page.goto("/settings");
  48  |     await page.getByRole("button", { name: /Upgrade Plan/i }).click();
  49  | 
  50  |     const dialogCard = page.locator(".modal-dialog-content");
  51  |     await expect(dialogCard).toBeVisible();
  52  |     const cardBox = await dialogCard.boundingBox();
  53  |     expect(cardBox).not.toBeNull();
  54  |     expect(cardBox!.y).toBeGreaterThanOrEqual(0);
  55  |     expect(cardBox!.y + cardBox!.height).toBeLessThanOrEqual(768);
  56  | 
  57  |     await page.keyboard.press("Escape");
  58  |     await expect(dialogCard).toBeHidden();
  59  | 
  60  |     // 2. Test mobile 390px width
  61  |     await page.setViewportSize({ width: 390, height: 844 });
  62  |     await page.goto("/settings");
  63  |     await page.getByRole("button", { name: /Upgrade Plan/i }).click();
  64  | 
  65  |     await expect(dialogCard).toBeVisible();
  66  |     const mobileBox = await dialogCard.boundingBox();
  67  |     expect(mobileBox).not.toBeNull();
  68  |     expect(mobileBox!.width).toBeLessThanOrEqual(390);
  69  | 
  70  |     await page.keyboard.press("Escape");
  71  |     await expect(dialogCard).toBeHidden();
  72  |   });
  73  | 
  74  |   test("evidence drawer covers viewport, dims sidebar, and locks scroll", async ({ page }) => {
  75  |     await page.goto("/projects/proj-b2b/evidence");
> 76  |     await expect(page.getByRole("heading", { name: /Claims & evidence/i })).toBeVisible();
      |                                                                             ^ Error: expect(locator).toBeVisible() failed
  77  | 
  78  |     // Click on a source item to open the provenance drawer
  79  |     const sourceBtn = page.getByRole("button", { name: /Gartner Industry Note/i });
  80  |     if (await sourceBtn.isVisible()) {
  81  |       await sourceBtn.click();
  82  |       const drawer = page.getByRole("dialog", { name: /Gartner Industry Note/i });
  83  |       await expect(drawer).toBeVisible();
  84  | 
  85  |       // Check drawer backdrop covers entire viewport
  86  |       const backdrop = page.locator(".drawer-backdrop");
  87  |       await expect(backdrop).toBeVisible();
  88  |       const box = await backdrop.boundingBox();
  89  |       const viewport = page.viewportSize()!;
  90  |       expect(box!.width).toBeGreaterThanOrEqual(viewport.width - 1);
  91  |       expect(box!.height).toBeGreaterThanOrEqual(viewport.height - 1);
  92  | 
  93  |       // Verify body scroll is locked
  94  |       expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  95  | 
  96  |       // Close drawer
  97  |       await page.keyboard.press("Escape");
  98  |       await expect(drawer).toBeHidden();
  99  |       await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  100 |     }
  101 |   });
  102 | 
  103 |   test("decision record modal and hypothesis modal render globally and cleanly dismiss", async ({ page }) => {
  104 |     await page.goto("/projects/proj-b2b");
  105 |     await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();
  106 | 
  107 |     // Open record decision modal
  108 |     await page.getByRole("button", { name: /Record \/ confirm decision|Update recorded decision/i }).click();
  109 |     const decisionDialog = page.getByRole("dialog", { name: /Record validation decision/i });
  110 |     await expect(decisionDialog).toBeVisible();
  111 |     expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  112 | 
  113 |     await page.keyboard.press("Escape");
  114 |     await expect(decisionDialog).toBeHidden();
  115 |     await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  116 | 
  117 |     // Open new hypothesis modal
  118 |     await page.getByRole("button", { name: /New hypothesis/i }).click();
  119 |     const hypothesisDialog = page.getByRole("dialog", { name: /New business hypothesis/i });
  120 |     await expect(hypothesisDialog).toBeVisible();
  121 |     expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  122 | 
  123 |     await page.keyboard.press("Escape");
  124 |     await expect(hypothesisDialog).toBeHidden();
  125 |     await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  126 |   });
  127 | 
  128 |   test("settings reset workspace confirmation modal uses shared global dialog", async ({ page }) => {
  129 |     await page.goto("/settings");
  130 |     await page.getByRole("button", { name: /Reset demo/i }).click();
  131 | 
  132 |     const resetDialog = page.getByRole("dialog", { name: /Reset demo workspace\?/i });
  133 |     await expect(resetDialog).toBeVisible();
  134 |     expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");
  135 | 
  136 |     await page.getByRole("button", { name: /Cancel/i }).click();
  137 |     await expect(resetDialog).toBeHidden();
  138 |     await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  139 |   });
  140 | 
  141 |   test("opening and closing multiple modals across routes leaves zero residual body styles", async ({ page }) => {
  142 |     await page.goto("/projects/proj-b2b/branches");
  143 |     await page.getByRole("button", { name: /New branch/i }).click();
  144 | 
  145 |     const branchDialog = page.getByRole("dialog", { name: /Create hypothesis branch/i });
  146 |     await expect(branchDialog).toBeVisible();
  147 |     await page.keyboard.press("Escape");
  148 |     await expect(branchDialog).toBeHidden();
  149 | 
  150 |     // Navigate to Validation tab and switch to Experiments subtab
  151 |     await page.goto("/projects/proj-b2b/validate");
  152 |     await page.getByRole("button", { name: /Experiments/i }).click();
  153 |     await page.getByRole("button", { name: /New experiment/i }).click();
  154 |     const expDialog = page.getByRole("dialog", { name: /New experiment/i });
  155 |     await expect(expDialog).toBeVisible();
  156 |     await page.keyboard.press("Escape");
  157 |     await expect(expDialog).toBeHidden();
  158 | 
  159 |     // Verify document.body styles are completely clean
  160 |     const finalOverflow = await page.evaluate(() => document.body.style.overflow);
  161 |     expect(finalOverflow).toBe("");
  162 |   });
  163 | });
  164 | 
```
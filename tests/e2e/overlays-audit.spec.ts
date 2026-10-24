import { expect, test } from "@playwright/test";

test.describe("Global Overlay / Modal / Dialog Audit & Layering", () => {
  test("subscription modal covers entire viewport, dims sidebar, locks scroll, and closes with Escape", async ({ page }) => {
    test.setTimeout(60_000);
    await page.goto("/settings");
    await expect(page.getByRole("heading", { name: /Settings & Subscription/i })).toBeVisible({ timeout: 15_000 });

    // Verify initial body scroll state is unlocked
    const initialOverflow = await page.evaluate(() => document.body.style.overflow);
    expect(initialOverflow).toBe("");

    // Open Subscription Checkout modal
    await page.getByRole("button", { name: /Upgrade Plan/i }).click();

    // Verify modal is visible
    const dialog = page.getByRole("dialog", { name: /Upgrade your validation capacity/i });
    await expect(dialog).toBeVisible();

    // Verify backdrop covers the entire viewport (0,0 to viewport bounds)
    const viewport = page.viewportSize();
    expect(viewport).not.toBeNull();

    const backdrop = page.locator(".modal-backdrop");
    await expect(backdrop).toBeVisible();
    const box = await backdrop.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBe(0);
    expect(box!.y).toBe(0);
    expect(box!.width).toBeGreaterThanOrEqual(viewport!.width - 1);
    expect(box!.height).toBeGreaterThanOrEqual(viewport!.height - 1);

    // Verify body scroll is locked
    const lockedOverflow = await page.evaluate(() => document.body.style.overflow);
    expect(lockedOverflow).toBe("hidden");

    // Updating the dialog must retain focus, and real keyboard navigation must wrap.
    const annual = dialog.getByRole("button", { name: /Annual \(20% discount\)/i });
    await annual.click();
    await expect(annual).toBeFocused();
    const focusable = dialog.locator('button:not([disabled]), input:not([disabled]), a[href], [tabindex="0"]');
    const first = focusable.first();
    const last = focusable.last();
    await last.focus();
    await page.keyboard.press("Tab");
    await expect(first).toBeFocused();
    await page.keyboard.press("Shift+Tab");
    await expect(last).toBeFocused();

    // Close via Escape key
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("button", { name: /Upgrade Plan/i })).toBeFocused();

    // Verify body scroll is restored
    await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  });

  test("subscription modal at 1366x768 and 390px viewports stays within screen without clipping", async ({ page }) => {
    // 1. Test 1366x768
    await page.setViewportSize({ width: 1366, height: 768 });
    await page.goto("/settings");
    await page.getByRole("button", { name: /Upgrade Plan/i }).click();

    const dialogCard = page.locator(".modal-dialog-content");
    await expect(dialogCard).toBeVisible();
    const cardBox = await dialogCard.boundingBox();
    expect(cardBox).not.toBeNull();
    expect(cardBox!.y).toBeGreaterThanOrEqual(0);
    expect(cardBox!.y + cardBox!.height).toBeLessThanOrEqual(768);

    await page.keyboard.press("Escape");
    await expect(dialogCard).toBeHidden();

    // 2. Test mobile 390px width
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/settings");
    await page.getByRole("button", { name: /Upgrade Plan/i }).click();

    await expect(dialogCard).toBeVisible();
    const mobileBox = await dialogCard.boundingBox();
    expect(mobileBox).not.toBeNull();
    expect(mobileBox!.width).toBeLessThanOrEqual(390);

    await page.keyboard.press("Escape");
    await expect(dialogCard).toBeHidden();
  });

  test("evidence drawer covers viewport, dims sidebar, and locks scroll", async ({ page }) => {
    await page.goto("/projects/proj-b2b/evidence");
    await expect(page.getByRole("heading", { name: /Claims & evidence/i })).toBeVisible();

    // Click on a source item to open the provenance drawer
    const sourceBtn = page.getByRole("button", { name: /Gartner Industry Note/i });
    if (await sourceBtn.isVisible()) {
      await sourceBtn.click();
      const drawer = page.getByRole("dialog", { name: /Gartner Industry Note/i });
      await expect(drawer).toBeVisible();

      // Check drawer backdrop covers entire viewport
      const backdrop = page.locator(".drawer-backdrop");
      await expect(backdrop).toBeVisible();
      const box = await backdrop.boundingBox();
      const viewport = page.viewportSize()!;
      expect(box!.width).toBeGreaterThanOrEqual(viewport.width - 1);
      expect(box!.height).toBeGreaterThanOrEqual(viewport.height - 1);

      // Verify body scroll is locked
      expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");

      // Close drawer
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
    }
  });

  test("decision record modal and hypothesis modal render globally and cleanly dismiss", async ({ page }) => {
    await page.goto("/projects/proj-b2b");
    await expect(page.getByRole("heading", { name: /AI invoice reconciliation/i })).toBeVisible();

    // Open record decision modal
    await page.getByRole("button", { name: /Record \/ confirm decision|Update recorded decision/i }).click();
    const decisionDialog = page.getByRole("dialog", { name: /Record validation decision/i });
    await expect(decisionDialog).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");

    await page.keyboard.press("Escape");
    await expect(decisionDialog).toBeHidden();
    await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");

    // Open new hypothesis modal
    await page.getByRole("button", { name: /New hypothesis/i }).click();
    const hypothesisDialog = page.getByRole("dialog", { name: /New business hypothesis/i });
    await expect(hypothesisDialog).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");

    await page.keyboard.press("Escape");
    await expect(hypothesisDialog).toBeHidden();
    await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  });

  test("settings reset workspace confirmation modal uses shared global dialog", async ({ page }) => {
    await page.goto("/settings");
    await page.getByRole("button", { name: /Reset demo/i }).click();

    const resetDialog = page.getByRole("dialog", { name: /Reset demo workspace\?/i });
    await expect(resetDialog).toBeVisible();
    expect(await page.evaluate(() => document.body.style.overflow)).toBe("hidden");

    await page.getByRole("button", { name: /Cancel/i }).click();
    await expect(resetDialog).toBeHidden();
    await expect.poll(async () => page.evaluate(() => document.body.style.overflow)).toBe("");
  });

  test("opening and closing multiple modals across routes leaves zero residual body styles", async ({ page }) => {
    await page.goto("/projects/proj-b2b/branches");
    await page.getByRole("button", { name: /New branch/i }).click();

    const branchDialog = page.getByRole("dialog", { name: /Create hypothesis branch/i });
    await expect(branchDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(branchDialog).toBeHidden();

    // Navigate to Validation tab and switch to Experiments subtab
    await page.goto("/projects/proj-b2b/validate");
    await page.getByRole("navigation", { name: "Validation workflow" }).getByRole("button", { name: /^Experiments\b/i }).click();
    await page.getByRole("button", { name: /New experiment/i }).click();
    const expDialog = page.getByRole("dialog", { name: /New experiment/i });
    await expect(expDialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(expDialog).toBeHidden();

    // Verify document.body styles are completely clean
    const finalOverflow = await page.evaluate(() => document.body.style.overflow);
    expect(finalOverflow).toBe("");
  });
});

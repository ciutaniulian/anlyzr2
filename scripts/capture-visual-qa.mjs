/* global document, localStorage, sessionStorage */
import { chromium } from 'file:///d:/anlyzr2/node_modules/playwright/index.mjs';
import path from 'path';
import fs from 'fs';

const BASE_URL = 'http://127.0.0.1:5174';
const OUTPUT_DIR = 'd:/anlyzr2/output/playwright';

async function runVisualQA() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  console.log('Launching headless Chromium for Visual QA audit...');
  const browser = await chromium.launch({ headless: true });

  const viewports = [
    { name: 'desktop-1280', width: 1280, height: 800, scale: 1 },
    { name: 'desktop-1440', width: 1440, height: 900, scale: 2 },
    { name: 'mobile-375', width: 375, height: 812, scale: 2 },
  ];

  let allPassed = true;

  for (const vp of viewports) {
    console.log(`\nAuditing viewport: ${vp.name} (${vp.width}x${vp.height})...`);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      deviceScaleFactor: vp.scale,
      // Clear storage to ensure unauthenticated public landing view
      storageState: { cookies: [], origins: [] },
    });
    const page = await context.newPage();

    // Clear any tokens/session storage to force public/unauthenticated state
    await page.goto(`${BASE_URL}/`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      localStorage.clear();
      sessionStorage.clear();
    });
    await page.goto(`${BASE_URL}/`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);

    // Verify horizontal overflow
    const overflowMetrics = await page.evaluate(() => {
      const docWidth = document.documentElement.clientWidth;
      const scrollWidth = document.documentElement.scrollWidth;
      return {
        docWidth,
        scrollWidth,
        hasOverflow: scrollWidth > docWidth,
      };
    });

    const overflowStatus = overflowMetrics.hasOverflow ? 'FAILED ❌' : 'PASSED ✅';
    console.log(`  [Overflow Check]: ${overflowStatus} (client: ${overflowMetrics.docWidth}px, scroll: ${overflowMetrics.scrollWidth}px)`);

    if (overflowMetrics.hasOverflow) {
      allPassed = false;
    }

    // Capture screenshots
    if (vp.name === 'desktop-1280') {
      const p = path.join(OUTPUT_DIR, 'desktop-1280.png');
      await page.screenshot({ path: p });
      console.log(`  Saved: ${p}`);
    } else if (vp.name === 'desktop-1440') {
      await page.screenshot({ path: path.join(OUTPUT_DIR, 'desktop-landing.png') });
      await page.screenshot({ path: path.join(OUTPUT_DIR, 'public-landing-desktop.png') });
      await page.screenshot({ path: path.join(OUTPUT_DIR, 'desktop-landing-full.png'), fullPage: true });
      console.log(`  Saved: desktop-landing.png, public-landing-desktop.png, desktop-landing-full.png`);
    } else if (vp.name === 'mobile-375') {
      await page.screenshot({ path: path.join(OUTPUT_DIR, 'mobile-landing.png') });
      await page.screenshot({ path: path.join(OUTPUT_DIR, 'public-landing-mobile.png') });
      console.log(`  Saved: mobile-landing.png, public-landing-mobile.png`);
    }

    await context.close();
  }

  await browser.close();

  console.log('\n--- VISUAL QA SUMMARY ---');
  if (allPassed) {
    console.log('ALL VIEWPORTS: Zero horizontal overflow detected. ✅');
  } else {
    console.error('OVERFLOW DETECTED in one or more viewports! ❌');
    process.exit(1);
  }
}

runVisualQA().catch((err) => {
  console.error('Visual QA error:', err);
  process.exit(1);
});

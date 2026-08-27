const { chromium } = require("@playwright/test");
const path = require("path");

const artifactDir = "C:\\Users\\ciuta\\.gemini\\antigravity-ide\\brain\\37ce24ca-1380-4fe2-a321-fedb84b51f8c";

async function capture() {
  const browser = await chromium.launch();

  // 1. Desktop 1440
  const contextDesktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const pageD = await contextDesktop.newPage();

  await pageD.goto("http://127.0.0.1:5173/");
  await pageD.waitForSelector(".workspace-stack");
  await pageD.screenshot({ path: path.join(artifactDir, "desktop_home.png"), fullPage: true });

  await pageD.goto("http://127.0.0.1:5173/projects");
  await pageD.waitForSelector(".workspace-stack, .projects-layout");
  await pageD.screenshot({ path: path.join(artifactDir, "desktop_create_idea.png"), fullPage: true });

  await pageD.goto("http://127.0.0.1:5173/projects/proj-b2b");
  await pageD.waitForSelector(".workspace-stack");
  await pageD.screenshot({ path: path.join(artifactDir, "desktop_project_overview.png"), fullPage: true });

  await pageD.goto("http://127.0.0.1:5173/projects/proj-b2b/validate");
  await pageD.waitForSelector(".workspace-stack");
  await pageD.screenshot({ path: path.join(artifactDir, "desktop_b2b_validation.png"), fullPage: true });

  await pageD.goto("http://127.0.0.1:5173/projects/proj-b2c/validate");
  await pageD.waitForSelector(".workspace-stack");
  await pageD.screenshot({ path: path.join(artifactDir, "desktop_b2c_landing_page.png"), fullPage: true });

  await pageD.goto("http://127.0.0.1:5173/settings");
  await pageD.waitForSelector(".workspace-stack");
  await pageD.screenshot({ path: path.join(artifactDir, "desktop_settings.png"), fullPage: true });

  // 2. Mobile 390
  const contextMobile = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pageM = await contextMobile.newPage();

  await pageM.goto("http://127.0.0.1:5173/projects/proj-b2b");
  await pageM.waitForSelector(".workspace-stack");
  await pageM.screenshot({ path: path.join(artifactDir, "mobile_project_overview.png"), fullPage: true });


  await browser.close();
  console.log("Screenshots captured successfully.");
}

capture().catch((err) => {
  console.error(err);
  process.exit(1);
});

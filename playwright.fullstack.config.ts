import { defineConfig, devices } from "@playwright/test";

const frontendPort = process.env.ANLYZR_E2E_FRONTEND_PORT ?? "5173";
const frontendOrigin = `http://127.0.0.1:${frontendPort}`;

export default defineConfig({
  testDir: "./tests/fullstack",
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: false,
  workers: 1,
  use: {
    baseURL: frontendOrigin,
    trace: "on-first-retry",
  },
  webServer: {
    command: `npx vite --port ${frontendPort} --strictPort --host 127.0.0.1`,
    url: frontendOrigin,
    timeout: 30_000,
    reuseExistingServer: false,
    env: {
      VITE_APP_MODE: "production",
      VITE_API_URL: `http://127.0.0.1:${process.env.ANLYZR_E2E_BACKEND_PORT ?? "8080"}`,
    },
  },
  projects: [
    {
      name: "fullstack-chrome",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } },
    },
  ],
});

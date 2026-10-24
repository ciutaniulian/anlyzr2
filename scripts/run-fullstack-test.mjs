#!/usr/bin/env node
import { spawn, spawnSync } from "child_process";
import http from "http";
import { readdirSync } from "fs";

const backendPort = process.env.ANLYZR_E2E_BACKEND_PORT ?? "8080";
const backendOrigin = `http://127.0.0.1:${backendPort}`;
let backendProcess = null;

function waitForUrl(url, timeoutMs = 45000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = () => {
      http.get(url, (res) => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 400) {
          resolve(true);
        } else {
          retry();
        }
      }).on("error", () => {
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) {
        reject(new Error(`Timed out waiting for ${url}`));
      } else {
        setTimeout(check, 1000);
      }
    };
    check();
  });
}

async function main() {
  console.log("=== Starting Full-Stack E2E Test Suite ===");

  // 1. Ensure PostgreSQL is running via Docker Compose
  if (process.env.ANLYZR_E2E_MANAGED_POSTGRES !== "true") {
    console.log("Checking PostgreSQL container...");
    const postgresStart = spawnSync("docker", ["compose", "up", "-d", "postgres"], { stdio: "inherit" });
    if (postgresStart.status !== 0) {
      throw new Error("PostgreSQL did not start. Start Docker Desktop and retry the full-stack suite.");
    }
  } else if (!process.env.SPRING_DATASOURCE_URL || !process.env.ANLYZR_E2E_POSTGRES_DB) {
    throw new Error("Managed PostgreSQL requires SPRING_DATASOURCE_URL and ANLYZR_E2E_POSTGRES_DB.");
  }

  // 2. Check if Spring Boot backend is already running
  try {
    await waitForUrl(`${backendOrigin}/actuator/health`, 2000);
    if (process.env.ANLYZR_E2E_MANAGED_POSTGRES === "true" && process.env.ANLYZR_E2E_REUSE_BACKEND !== "true") {
      throw new Error("Managed PostgreSQL cannot reuse an existing backend without ANLYZR_E2E_REUSE_BACKEND=true.");
    }
    console.log(`Using explicitly available backend on port ${backendPort}.`);
  } catch {
    // Refuse an occupied port instead of writing to an unrelated healthy service.
    try {
      await waitForUrl(`${backendOrigin}/actuator/health`, 1000);
      throw new Error("Backend port is occupied; select a free ANLYZR_E2E_BACKEND_PORT or explicitly authorize reuse.");
    } catch (error) {
      if (error.message.startsWith("Backend port is occupied")) throw error;
    }
    console.log("Starting Spring Boot backend against PostgreSQL...");
    const build = spawnSync("mvn", ["-q", "-DskipTests", "package"], { cwd: "backend", stdio: "inherit", shell: process.platform === "win32", windowsHide: true });
    if (build.status !== 0) throw new Error("Backend package failed.");
    const jar = readdirSync("backend/target").find(name => name.endsWith(".jar") && !name.endsWith("-sources.jar"));
    if (!jar) throw new Error("Backend executable jar is missing.");
    backendProcess = spawn("java", ["-jar", `target/${jar}`, "--spring.profiles.active=dev"], {
      cwd: "backend",
      windowsHide: true,
      stdio: "inherit",
      env: {
        ...process.env,
        SERVER_PORT: backendPort,
        SPRING_DATASOURCE_URL: process.env.SPRING_DATASOURCE_URL ?? "jdbc:postgresql://localhost:5432/anlyzr",
        SPRING_DATASOURCE_USERNAME: process.env.SPRING_DATASOURCE_USERNAME ?? "anlyzr",
        SPRING_DATASOURCE_PASSWORD: process.env.SPRING_DATASOURCE_PASSWORD ?? "anlyzr",
        SPRING_DATASOURCE_DRIVER_CLASS_NAME: "org.postgresql.Driver",
        SPRING_JPA_DATABASE_PLATFORM: "org.hibernate.dialect.PostgreSQLDialect",
        SPRING_H2_CONSOLE_ENABLED: "false",
        ANLYZR_BOARD_WORKER_ENABLED: "false",
      },
    });

    try {
      await waitForUrl(`${backendOrigin}/actuator/health`, 60000);
      console.log("Spring Boot backend is UP and HEALTHY.");
    } catch (err) {
      console.error("Failed to start Spring Boot backend within 60s:", err);
      if (backendProcess) backendProcess.kill();
      process.exit(1);
    }
  }

  // 3. Run Playwright Full-Stack Test
  console.log("Executing Playwright Full-Stack E2E Test...");
  const playwrightRun = spawnSync("npx", ["playwright", "test", "--config", "playwright.fullstack.config.ts"], {
    stdio: "inherit",
    shell: true,
    windowsHide: true,
  });

  // 4. Teardown
  if (backendProcess) {
    console.log("Stopping Spring Boot background process...");
    backendProcess.kill();
  }

  console.log(`Full-Stack E2E exited with code: ${playwrightRun.status}`);
  process.exit(playwrightRun.status ?? 1);
}

main().catch((err) => {
  if (backendProcess) backendProcess.kill();
  console.error("Test orchestrator failed:", err);
  process.exit(1);
});

import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

describe("Anlyzr MCP startup", () => {
  it("refuses to start without an authenticated backend credential", () => {
    const env = { ...process.env };
    delete env.ANLYZR_API_KEY;
    delete env.ANLYZR_TOKEN;
    const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/anlyzr-mcp.ts"], {
      cwd: process.cwd(),
      env,
      encoding: "utf8",
      timeout: 10_000,
    });
    expect(result.status).toBe(1);
    expect(result.stdout).toBe("");
    expect(result.stderr).toContain("Set ANLYZR_API_KEY");
  });
});

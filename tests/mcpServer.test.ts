import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { describe, expect, it } from "vitest";

describe("Anlyzr MCP startup", () => {
  it("starts without ANLYZR_API_KEY and answers initialize and tools/list ready for browser device login", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "anlyzr-mcp-startup-"));
    const credentialsPath = path.join(tmpDir, "credentials.json");
    try {
      const env = { ...process.env, ANLYZR_CREDENTIALS_PATH: credentialsPath, ANLYZR_NO_BROWSER: "1" };
      delete env.ANLYZR_API_KEY;
      delete env.ANLYZR_TOKEN;
      const input =
        [
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: { protocolVersion: "2024-11-05" },
          }),
          JSON.stringify({
            jsonrpc: "2.0",
            id: 2,
            method: "tools/list",
          }),
        ].join("\n") + "\n";

      const result = spawnSync(process.execPath, ["--import", "tsx", "scripts/anlyzr-mcp.ts"], {
        cwd: process.cwd(),
        env,
        input,
        encoding: "utf8",
        timeout: 10_000,
      });

      expect(result.status).toBe(0);
      const lines = result.stdout.trim().split(/\r?\n/).filter(Boolean);
      expect(lines.length).toBe(2);
      const initMsg = JSON.parse(lines[0]);
      expect(initMsg.id).toBe(1);
      expect(initMsg.result.serverInfo.name).toBe("anlyzr-cloud-relay");

      const toolsMsg = JSON.parse(lines[1]);
      expect(toolsMsg.id).toBe(2);
      const toolNames = toolsMsg.result.tools.map((t: { name: string }) => t.name);
      expect(toolNames).toContain("anlyzr_auth_status");
      expect(toolNames).toContain("anlyzr_create_idea");
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

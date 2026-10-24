// @vitest-environment node
import { spawn } from "node:child_process";
import { createServer, type ServerResponse } from "node:http";
import { once } from "node:events";
import { type AddressInfo } from "node:net";
import { describe, expect, it } from "vitest";

describe("stdio MCP bridge", () => {
  it.each([
    ["source", ["--import", "tsx", "scripts/anlyzr-mcp.ts"]],
    ["portable desktop package", ["plugins/anlyzr-openai/server/anlyzr-mcp.mjs"]],
  ])("%s forwards backend responses without inventing local tool results", async (_name, args) => {
    let stream: ServerResponse | undefined;
    const server = createServer((request, response) => {
      if (request.url === "/api/mcp/sse") {
        expect(request.headers["x-api-key"]).toBe("anlyzr_test_token");
        stream = response;
        response.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" });
        response.write("event: endpoint\ndata: /api/mcp/messages?sessionId=test\n\n");
        return;
      }
      if (request.url === "/api/mcp/messages?sessionId=test") {
        expect(request.headers["x-api-key"]).toBe("anlyzr_test_token");
        let body = "";
        request.on("data", (chunk) => { body += chunk.toString(); });
        request.on("end", () => {
          const message = JSON.parse(body) as { id: number };
          response.writeHead(202).end();
          stream?.write(`data: ${JSON.stringify({ jsonrpc: "2.0", id: message.id, error: { code: -32603, message: "Backend unavailable" } })}\n\n`);
        });
        return;
      }
      response.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const port = (server.address() as AddressInfo).port;
    const child = spawn(process.execPath, args, {
      cwd: process.cwd(),
      env: { ...process.env, ANLYZR_API_URL: `http://127.0.0.1:${port}`, ANLYZR_API_KEY: "anlyzr_test_token" },
      stdio: ["pipe", "pipe", "pipe"],
    });

    try {
      const response = new Promise<string>((resolve, reject) => {
        let output = "";
        const timer = setTimeout(() => reject(new Error("Timed out waiting for MCP response")), 10_000);
        child.stdout.on("data", (chunk) => {
          output += chunk.toString();
          const newline = output.indexOf("\n");
          if (newline >= 0) {
            clearTimeout(timer);
            resolve(output.slice(0, newline));
          }
        });
        child.on("error", reject);
      });
      child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "anlyzr_create_idea", arguments: {} } })}\n`);
      expect(JSON.parse(await response)).toEqual({
        jsonrpc: "2.0",
        id: 7,
        error: { code: -32603, message: "Backend unavailable" },
      });
    } finally {
      child.kill();
      stream?.end();
      server.close();
      await once(server, "close");
    }
  }, 20_000);
});

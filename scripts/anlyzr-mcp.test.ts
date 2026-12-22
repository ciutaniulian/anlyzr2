import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { PassThrough } from "node:stream";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createMcpBridge,
  normalizeApiBaseUrl,
  persistCredential,
  resolveCredential,
  sanitizeCredential,
} from "./anlyzr-mcp";

function createSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { "Content-Type": "text/event-stream" },
  });
}

describe("anlyzr-mcp bridge: device login fallback, credential persistence, and timeout recovery", () => {
  let tmpDir: string;
  let credentialsPath: string;

  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "anlyzr-mcp-test-"));
    credentialsPath = path.join(tmpDir, "credentials.json");
  });

  afterEach(() => {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup failures on Windows file locks
    }
  });

  it("resolves credentials in priority order (env -> credentials.json -> none) and ignores unexpanded ${ANLYZR_API_KEY} placeholders", () => {
    const apiBaseUrl = "http://localhost:8080/";
    expect(normalizeApiBaseUrl(apiBaseUrl)).toBe("http://localhost:8080");
    expect(sanitizeCredential("${ANLYZR_API_KEY}")).toBeNull();
    expect(sanitizeCredential("")).toBeNull();

    // 1. No env and no file -> none
    expect(
      resolveCredential(apiBaseUrl, credentialsPath, {
        ANLYZR_API_KEY: "${ANLYZR_API_KEY}",
      })
    ).toEqual({
      credential: null,
      source: "none",
    });

    // 2. Persist credential to credentials.json -> credentials_file
    persistCredential(credentialsPath, apiBaseUrl, "anlyzr_persisted_key_123", {
      userEmail: "founder@anlyzr.dev",
      scopes: ["mcp:read", "mcp:write"],
    });
    expect(fs.existsSync(credentialsPath)).toBe(true);
    const parsedFile = JSON.parse(fs.readFileSync(credentialsPath, "utf-8"));
    expect(parsedFile["http://localhost:8080"].apiKey).toBe("anlyzr_persisted_key_123");

    expect(
      resolveCredential(apiBaseUrl, credentialsPath, {
        ANLYZR_API_KEY: "${ANLYZR_API_KEY}",
      })
    ).toEqual({
      credential: "anlyzr_persisted_key_123",
      source: "credentials_file",
    });

    // 3. Explicit env var overrides credentials.json -> env
    expect(
      resolveCredential(apiBaseUrl, credentialsPath, {
        ANLYZR_API_KEY: "anlyzr_env_override_999",
      })
    ).toEqual({
      credential: "anlyzr_env_override_999",
      source: "env",
    });
  });

  it("handles initialize and tools/list locally when unauthenticated without exiting", async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const errorOutput = new PassThrough();
    const outLines: string[] = [];
    output.on("data", (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) {
        outLines.push(line);
      }
    });

    const fetchMock = vi.fn();
    const bridge = createMcpBridge({
      apiBaseUrl: "http://localhost:8080",
      credentialsPath,
      env: { ANLYZR_API_KEY: "${ANLYZR_API_KEY}" },
      input,
      output,
      errorOutput,
      fetchImpl: fetchMock as unknown as typeof fetch,
      openBrowser: vi.fn(),
    });

    await bridge.handleLine(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2024-11-05" },
      })
    );
    await bridge.handleLine(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/list",
      })
    );

    expect(outLines.length).toBe(2);
    const initResp = JSON.parse(outLines[0]);
    expect(initResp.id).toBe(1);
    expect(initResp.result.serverInfo.name).toBe("anlyzr-cloud-relay");

    const toolsResp = JSON.parse(outLines[1]);
    expect(toolsResp.id).toBe(2);
    const toolNames = toolsResp.result.tools.map((t: { name: string }) => t.name);
    expect(toolNames).toContain("anlyzr_auth_status");
    expect(toolNames).toContain("anlyzr_create_idea");
    expect(toolNames).toContain("anlyzr_validate_hypothesis");
    expect(toolNames).toContain("anlyzr_get_board_run");
    expect(toolNames).toContain("anlyzr_launch_smoke_test");
    expect(toolNames).toContain("anlyzr_check_experiment_pulse");
    expect(fetchMock).not.toHaveBeenCalled();

    bridge.close();
  });

  it("initiates device login on first unauthenticated tool call, opens browser, persists token on approval, connects SSE, and executes the pending tool call", async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const errorOutput = new PassThrough();
    const outLines: string[] = [];
    output.on("data", (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) {
        outLines.push(line);
      }
    });

    let tokenPollCount = 0;
    const forwardedBodies: Array<{ url: string; headers: Record<string, string>; body: string }> = [];
    const openBrowser = vi.fn();

    const fetchMock = vi.fn(async (inputUrl: RequestInfo | URL, init?: RequestInit) => {
      const url = inputUrl.toString();
      if (url === "http://localhost:8080/api/auth/mcp-device/start") {
        return new Response(
          JSON.stringify({
            deviceCode: "dev-code-secret-1",
            userCode: "AHA9-0SEC",
            verificationUri: "http://localhost:5173/mcp-auth",
            verificationUriComplete: "http://localhost:5173/mcp-auth?code=AHA9-0SEC",
            expiresIn: 600,
            intervalSeconds: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "http://localhost:8080/api/auth/mcp-device/token") {
        tokenPollCount++;
        if (tokenPollCount === 1) {
          return new Response(
            JSON.stringify({
              status: "pending",
              error: "authorization_pending",
            }),
            { status: 202, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            status: "redeemed",
            apiKey: "anlyzr_issued_device_token_777",
            scopes: ["mcp:read", "mcp:write"],
            userEmail: "alex@anlyzr.dev",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "http://localhost:8080/api/mcp/sse") {
        return createSseResponse([
          "event: endpoint\ndata: /api/mcp/messages?sessionId=mcp-ses-123\n\n",
          `event: message\ndata: ${JSON.stringify({
            jsonrpc: "2.0",
            id: 10,
            result: {
              content: [{ type: "text", text: JSON.stringify({ success: true, projectId: "proj-aha-1" }) }],
            },
          })}\n\n`,
        ]);
      }

      if (url === "http://localhost:8080/api/mcp/messages?sessionId=mcp-ses-123") {
        forwardedBodies.push({
          url,
          headers: (init?.headers as Record<string, string>) ?? {},
          body: String(init?.body ?? ""),
        });
        return new Response("Accepted", { status: 202 });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const bridge = createMcpBridge({
      apiBaseUrl: "http://localhost:8080",
      appBaseUrl: "http://localhost:5173",
      credentialsPath,
      env: {},
      input,
      output,
      errorOutput,
      fetchImpl: fetchMock as unknown as typeof fetch,
      openBrowser,
      pollTimeoutMs: 2000,
      pollIntervalMs: 15,
    });

    const toolCallReq = {
      jsonrpc: "2.0",
      id: 10,
      method: "tools/call",
      params: {
        name: "anlyzr_create_idea",
        arguments: {
          name: "DentalVerify AI",
          originalIdea: "Automated real-time dental insurance eligibility checks",
          targetCustomer: "Private dental clinic managers",
        },
      },
    };

    await bridge.handleLine(JSON.stringify(toolCallReq));

    // Verify browser was opened with verificationUriComplete
    expect(openBrowser).toHaveBeenCalledWith("http://localhost:5173/mcp-auth?code=AHA9-0SEC");
    expect(tokenPollCount).toBe(2);

    // Verify token was persisted to credentials.json
    expect(fs.existsSync(credentialsPath)).toBe(true);
    const savedCreds = JSON.parse(fs.readFileSync(credentialsPath, "utf-8"));
    expect(savedCreds["http://localhost:8080"].apiKey).toBe("anlyzr_issued_device_token_777");

    // Verify pending tool call was forwarded to /api/mcp/messages with X-API-Key header
    expect(forwardedBodies.length).toBe(1);
    expect(forwardedBodies[0].headers["X-API-Key"]).toBe("anlyzr_issued_device_token_777");
    expect(JSON.parse(forwardedBodies[0].body).params.name).toBe("anlyzr_create_idea");

    // Verify SSE response was emitted to stdout
    expect(outLines.length).toBe(1);
    const toolResponse = JSON.parse(outLines[0]);
    expect(toolResponse.id).toBe(10);
    expect(toolResponse.result.content[0].text).toContain("proj-aha-1");

    bridge.close();
  });

  it("returns an actionable tool message with verificationUriComplete and userCode when polling times out, and redeems on the next tool call once approved", async () => {
    const input = new PassThrough();
    const output = new PassThrough();
    const errorOutput = new PassThrough();
    const outLines: string[] = [];
    output.on("data", (chunk) => {
      for (const line of chunk.toString().split(/\r?\n/).filter(Boolean)) {
        outLines.push(line);
      }
    });

    let userApprovedInBrowser = false;
    let startCalls = 0;

    const fetchMock = vi.fn(async (inputUrl: RequestInfo | URL) => {
      const url = inputUrl.toString();
      if (url === "http://localhost:8080/api/auth/mcp-device/start") {
        startCalls++;
        return new Response(
          JSON.stringify({
            deviceCode: "dev-code-timeout-1",
            userCode: "WAIT-4455",
            verificationUri: "http://localhost:5173/mcp-auth",
            verificationUriComplete: "http://localhost:5173/mcp-auth?code=WAIT-4455",
            expiresIn: 600,
            intervalSeconds: 1,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "http://localhost:8080/api/auth/mcp-device/token") {
        if (!userApprovedInBrowser) {
          return new Response(
            JSON.stringify({ status: "pending", error: "authorization_pending" }),
            { status: 202, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(
          JSON.stringify({
            status: "redeemed",
            apiKey: "anlyzr_redeemed_after_timeout_888",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url === "http://localhost:8080/api/mcp/sse") {
        return createSseResponse([
          "event: endpoint\ndata: /api/mcp/messages?sessionId=mcp-ses-999\n\n",
        ]);
      }

      if (url === "http://localhost:8080/api/mcp/messages?sessionId=mcp-ses-999") {
        return new Response("Accepted", { status: 202 });
      }

      throw new Error(`Unexpected fetch URL: ${url}`);
    });

    const bridge = createMcpBridge({
      apiBaseUrl: "http://localhost:8080",
      credentialsPath,
      env: {},
      input,
      output,
      errorOutput,
      fetchImpl: fetchMock as unknown as typeof fetch,
      openBrowser: vi.fn(),
      pollTimeoutMs: 40,
      pollIntervalMs: 15,
    });

    // 1. First tool call times out because user hasn't clicked Approve yet
    await bridge.handleLine(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 21,
        method: "tools/call",
        params: { name: "anlyzr_get_verdict", arguments: { projectId: "proj-1" } },
      })
    );

    expect(outLines.length).toBe(1);
    const timeoutResp = JSON.parse(outLines[0]);
    expect(timeoutResp.id).toBe(21);
    expect(timeoutResp.result.isError).toBe(true);
    const payload = JSON.parse(timeoutResp.result.content[0].text);
    expect(payload.status).toBe("authorization_pending");
    expect(payload.userCode).toBe("WAIT-4455");
    expect(payload.verificationUriComplete).toBe("http://localhost:5173/mcp-auth?code=WAIT-4455");

    // 2. Now user approves in browser, and agent calls anlyzr_auth_status (or retries tool call)
    userApprovedInBrowser = true;
    await bridge.handleLine(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 22,
        method: "tools/call",
        params: { name: "anlyzr_auth_status", arguments: {} },
      })
    );

    // Should redeem existing pending challenge without calling /start a second time
    expect(startCalls).toBe(1);
    expect(outLines.length).toBe(2);
    const statusResp = JSON.parse(outLines[1]);
    const statusData = JSON.parse(statusResp.result.content[0].text);
    expect(statusData.authenticated).toBe(true);
    expect(statusData.source).toBe("device_auth");
    expect(bridge.getActiveCredential()).toBe("anlyzr_redeemed_after_timeout_888");

    bridge.close();
  });
});

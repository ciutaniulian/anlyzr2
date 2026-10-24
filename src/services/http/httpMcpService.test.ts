import { afterEach, describe, expect, it, vi } from "vitest";
import { checkMcpRelay, mcpEndpoint } from "./httpMcpService";
import { BASE_URL, setStoredToken } from "./httpClient";

const health = {
  status: "ready", serverInfo: { name: "anlyzr-cloud-relay", version: "1.0.0" },
  protocolVersion: "2024-11-05", transport: "sse", capabilities: { tools: { listChanged: false } },
  endpoints: { sse: "/api/mcp/sse", messages: "/api/mcp/messages" },
  tools: [{ name: "anlyzr_inspect_project", description: "Inspect a project" }], validationAvailable: false,
};

describe("MCP handshake", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.doUnmock("./httpClient"); setStoredToken(null); });

  it("checks the authenticated backend and resolves configuration URLs", async () => {
    setStoredToken("session-token");
    const fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify(health)));
    vi.stubGlobal("fetch", fetch);
    expect(await checkMcpRelay()).toEqual(health);
    expect(fetch).toHaveBeenCalledWith(`${BASE_URL}/api/mcp/health`, expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer session-token" }),
    }));
    expect(mcpEndpoint("/api/mcp/sse")).toBe(new URL(`${BASE_URL}/api/mcp/sse`, window.location.origin).href);
  });

  it.each(["", "https://relay.example.com/"])("uses the production API origin %s in client configuration", async apiUrl => {
    vi.doMock("./httpClient", () => ({ BASE_URL: apiUrl }));
    vi.resetModules();
    const service = await import("./httpMcpService");
    expect(service.mcpEndpoint("/api/mcp/sse")).toBe(apiUrl ? "https://relay.example.com/api/mcp/sse" : `${window.location.origin}/api/mcp/sse`);
  });

  it.each([null, { ...health, tools: [null] }, { ...health, protocolVersion: "unknown" }])(
    "rejects malformed handshakes with a useful error", async payload => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(payload))));
      await expect(checkMcpRelay()).rejects.toThrow("valid Anlyzr relay handshake");
    },
  );
});

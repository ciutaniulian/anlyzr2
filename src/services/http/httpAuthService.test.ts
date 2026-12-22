import { afterEach, describe, expect, it, vi } from "vitest";
import { HttpAuthService } from "./httpAuthService";
import { getStoredToken, setStoredToken, setStoredSession, httpFetch } from "./httpClient";

afterEach(() => { vi.unstubAllGlobals(); setStoredToken(null); });

describe("HttpAuthService session recovery", () => {
  it("keeps late expired requests in the same session when startup renews its credentials", async () => {
    setStoredSession({ token: "expired-at-startup", refreshToken: "old-refresh" });
    let finishOldRequest!: (response: Response) => void;
    let projectCalls = 0;
    const fetch = vi.fn((url: string) => {
      if (url.endsWith("/api/auth/session")) return Promise.resolve(new Response(JSON.stringify({
        user: { id: "same-user" }, token: "startup-fresh", refreshToken: "startup-refresh", expiresAt: "2099-01-01",
      })));
      if (++projectCalls === 1) return new Promise<Response>(resolve => { finishOldRequest = resolve; });
      return Promise.resolve(new Response(JSON.stringify({ success: true })));
    });
    vi.stubGlobal("fetch", fetch);
    const pending = httpFetch("/api/projects");
    await new HttpAuthService().getSession();
    finishOldRequest(new Response("{}", { status: 401 }));
    await expect(pending).resolves.toEqual({ success: true });
    expect(getStoredToken()).toBe("startup-fresh");
    expect(localStorage.getItem("anlyzr_refresh_token")).toBe("startup-refresh");
    expect(fetch.mock.calls.some(([url]) => url.endsWith("/api/auth/refresh"))).toBe(false);
  });
  it("preserves the token and propagates a temporary server failure", async () => {
    setStoredToken("valid-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Backend unavailable" }), { status: 503 })));

    await expect(new HttpAuthService().getSession()).rejects.toThrow("Backend unavailable");
    expect(getStoredToken()).toBe("valid-token");
  });

  it("returns no session and clears the token only for definitive unauthorized", async () => {
    setStoredToken("expired-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Expired" }), { status: 401 })));

    await expect(new HttpAuthService().getSession()).resolves.toBeNull();
    expect(getStoredToken()).toBeNull();
  });

  it("verifies and approves MCP device authorization challenges via /api/auth/mcp-device/*", async () => {
    setStoredToken("jwt-founder-token");
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/api/auth/mcp-device/verify?code=ABCD-EFGH")) {
        return new Response(
          JSON.stringify({
            userCode: "ABCD-EFGH",
            clientName: "Anlyzr MCP Bridge",
            requestedScopes: ["mcp:read", "mcp:write"],
            status: "pending",
          }),
          { status: 200 }
        );
      }
      if (url.endsWith("/api/auth/mcp-device/approve")) {
        const body = JSON.parse(String(init?.body ?? "{}"));
        return new Response(
          JSON.stringify({
            userCode: body.userCode,
            status: body.approved ? "approved" : "denied",
            message: body.approved ? "Device authorization approved." : "Device authorization denied.",
          }),
          { status: 200 }
        );
      }
      return new Response("Not Found", { status: 404 });
    });
    vi.stubGlobal("fetch", fetchMock);

    const svc = new HttpAuthService();
    const challenge = await svc.getMcpDeviceChallenge("ABCD-EFGH");
    expect(challenge).toEqual({
      userCode: "ABCD-EFGH",
      clientName: "Anlyzr MCP Bridge",
      requestedScopes: ["mcp:read", "mcp:write"],
      status: "pending",
      expiresAt: undefined,
    });

    const approved = await svc.approveMcpDeviceChallenge({
      userCode: "ABCD-EFGH",
      approved: true,
      decision: "approve",
    });
    expect(approved.status).toBe("approved");

    const denied = await svc.approveMcpDeviceChallenge({
      userCode: "ABCD-EFGH",
      approved: false,
      decision: "deny",
    });
    expect(denied.status).toBe("denied");
  });
});

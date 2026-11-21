import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { httpAuthService } from "../src/services/http/httpAuthService";
import { httpProjectService } from "../src/services/http/httpProjectService";
import { httpSubscriptionService } from "../src/services/http/httpSubscriptionService";
import { getStoredToken, setStoredSession } from "../src/services/http/httpClient";

const frontend = readFileSync("src/services/http/httpProjectService.ts", "utf8");
const controller = readFileSync("backend/src/main/java/dev/anlyzr/api/project/ProjectController.java", "utf8");

function normalize(path: string): string {
  return path.replace(/\$\{[^}]+\}|\{[^}]+\}/g, "{}").replace(/\?.*$/, "");
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  setStoredSession(null);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("project HTTP route contract", () => {
  it("has a backend mapping for every frontend project path", () => {
    const paths = [...frontend.matchAll(/[`"](\/api\/projects(?:\/[^`"]*)?)[`"](?=\s*[,)]|\s*\})/g)]
      .map((match) => normalize(match[1]));
    const backendPaths = new Set(
      [...controller.matchAll(/@(?:Get|Post|Patch|Put|Delete)Mapping(?:\("([^"]*)"\))?/g)]
        .map((match) => normalize(`/api/projects${match[1] ?? ""}`)),
    );
    expect(paths.length).toBeGreaterThan(35);
    expect([...new Set(paths)].filter((path) => !backendPaths.has(path))).toEqual([]);
  });

  it("wires HttpSubscriptionService methods over fetch", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        calls.push({ url, init });
        if (url.endsWith("/api/subscription/checkout")) {
          return jsonResponse({ checkoutUrl: "https://checkout.stripe.com/c/pay/cs_123", sessionId: "cs_123" });
        }
        if (url.endsWith("/api/subscription/portal")) {
          return jsonResponse({ portalUrl: "https://billing.stripe.com/p/session/bps_123" });
        }
        return jsonResponse({
          tier: "pro",
          billingInterval: "yearly",
          creditsRemaining: 100,
          creditsTotal: 100,
          limits: [],
        });
      })
    );

    const sub = await httpSubscriptionService.getSubscription();
    expect(sub.tier).toBe("pro");

    const checkout = await httpSubscriptionService.beginCheckout({ tier: "pro", interval: "yearly" });
    expect(checkout.sessionId).toBe("cs_123");

    const updated = await httpSubscriptionService.updateSubscription("team");
    expect(updated.tier).toBe("pro");

    const portal = await httpSubscriptionService.openCustomerPortal();
    expect(portal.portalUrl).toContain("billing.stripe.com");

    expect(calls.map((c) => `${c.init?.method ?? "GET"} ${new URL(c.url, "http://localhost").pathname}`)).toEqual([
      "GET /api/subscription",
      "POST /api/subscription/checkout",
      "POST /api/subscription/checkout",
      "GET /api/subscription",
      "POST /api/subscription/portal",
    ]);
  });

  it("wires HttpAuthService mutations and API key endpoints over fetch", async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        const body = typeof init?.body === "string" && init.body ? JSON.parse(init.body) : undefined;
        calls.push({ url, method, body });

        if (url.endsWith("/api/auth/login") || url.endsWith("/api/auth/register")) {
          return jsonResponse({
            user: { id: "u-1", name: "Founder", email: "founder@anlyzr.dev", role: "Founder" },
            token: "jwt-123",
          });
        }
        if (url.endsWith("/api/auth/forgot-password") || url.endsWith("/api/auth/reset-password")) {
          return jsonResponse({ message: "ok", success: true });
        }
        if (url.endsWith("/api/auth/api-keys") && method === "GET") {
          return jsonResponse([{ id: "key-1", name: "CLI", prefix: "anlz_1", scopes: ["projects:read"], createdAt: "2026-01-01T00:00:00Z" }]);
        }
        if (url.endsWith("/api/auth/api-keys") && method === "POST") {
          return jsonResponse({
            apiKey: "anlz_secret",
            metadata: { id: "key-2", name: "MCP", prefix: "anlz_2", scopes: ["projects:write"], createdAt: "2026-01-01T00:00:00Z" },
          });
        }
        return new Response(null, { status: 204 });
      })
    );

    const loggedIn = await httpAuthService.login("founder@anlyzr.dev", "pass-123");
    expect(loggedIn.token).toBe("jwt-123");
    expect(getStoredToken()).toBe("jwt-123");

    const registered = await httpAuthService.register("Founder", "founder@anlyzr.dev", "pass-123");
    expect(registered.user.id).toBe("u-1");

    const forgot = await httpAuthService.forgotPassword("  FOUNDER@ANLYZR.DEV ");
    expect(forgot.success).toBe(true);

    const reset = await httpAuthService.resetPassword(" tok-reset ", "new-pass-123");
    expect(reset.success).toBe(true);

    const keys = await httpAuthService.listApiKeys();
    expect(keys).toHaveLength(1);

    const createdKey = await httpAuthService.createApiKey({ name: "MCP", scopes: ["projects:write"] });
    expect(createdKey.apiKey).toBe("anlz_secret");

    await httpAuthService.revokeApiKey("key/with-slash");
    await httpAuthService.logout();
    expect(getStoredToken()).toBeNull();

    expect(calls.find((c) => c.url.endsWith("/api/auth/forgot-password"))?.body).toEqual({
      email: "founder@anlyzr.dev",
    });
    expect(calls.find((c) => c.url.endsWith("/api/auth/reset-password"))?.body).toEqual({
      token: "tok-reset",
      password: "new-pass-123",
    });
    expect(calls.some((c) => c.method === "DELETE" && c.url.endsWith("/api/auth/api-keys/key%2Fwith-slash"))).toBe(true);
  });

  it("wires HttpProjectService branch and metric endpoints over fetch and normalizes response", async () => {
    const calls: Array<{ url: string; method: string; body?: unknown }> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const method = init?.method ?? "GET";
        const body = typeof init?.body === "string" && init.body ? JSON.parse(init.body) : undefined;
        calls.push({ url, method, body });
        return jsonResponse({
          id: "proj-1",
          name: "Branch Wire Project",
          originalIdea: "Idea",
          targetCustomer: "DevOps Leads",
          validationRoute: { category: "developer_tool", label: "Next buyer test", strategy: "Test", recommendedTests: [] },
          branches: [{ id: "b-1", projectId: "proj-1", name: "DevOps Wedge" }],
          prospects: [{ id: "p-1", projectId: "proj-1", company: "Acme" }],
        });
      })
    );

    await httpProjectService.createBranch("proj-1", {
      name: "DevOps Wedge",
      reason: "Higher urgency",
      activateImmediately: true,
    });
    await httpProjectService.updateBranch("proj-1", "b-1", { name: "Updated Wedge" });
    await httpProjectService.updateBranchStatus("proj-1", "b-1", "testing");
    await httpProjectService.selectBranch("proj-1", "b-1");
    const promoted = await httpProjectService.promoteBranch("proj-1", "b-1", {
      experimentId: "exp-1",
      evidenceId: "ev-1",
    });
    await httpProjectService.deleteMetric("proj-1", "CAC / LTV");

    expect(promoted.validationRoute.category).toBe("developer_tool");
    expect(promoted.branches[0].assumptionsChanged).toEqual([]);
    expect(promoted.prospects[0].reasonForFit).toBe("");

    expect(calls.map((c) => `${c.method} ${new URL(c.url, "http://localhost").pathname}${new URL(c.url, "http://localhost").search}`)).toEqual([
      "POST /api/projects/proj-1/branches",
      "PATCH /api/projects/proj-1/branches/b-1",
      "PATCH /api/projects/proj-1/branches/b-1/status",
      "POST /api/projects/proj-1/branches/b-1/select",
      "POST /api/projects/proj-1/branches/b-1/promote",
      "DELETE /api/projects/proj-1/metrics?label=CAC%20%2F%20LTV",
    ]);
  });
});

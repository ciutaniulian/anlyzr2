import { afterEach, describe, expect, it, vi } from "vitest";
import { AUTH_EXPIRED_EVENT, getStoredToken, httpFetch, setStoredSession, setStoredToken } from "./httpClient";

describe("httpFetch authorization errors", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    setStoredToken(null);
  });

  it("preserves a valid session token when an action is forbidden", async () => {
    setStoredToken("valid-member-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Owner permission required" }), {
      status: 403,
      headers: { "Content-Type": "application/json" },
    })));

    await expect(httpFetch("/api/workspaces/current/members")).rejects.toMatchObject({
      status: 403,
      message: "Owner permission required",
    });
    expect(getStoredToken()).toBe("valid-member-token");
  });

  it.each(["previous-account-token", null])("does not clear a newer login after a late unauthorized response (%s)", async (requestToken) => {
    setStoredToken(requestToken);
    let finishRequest: ((response: Response) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((resolve) => { finishRequest = resolve; })));

    const request = httpFetch("/api/projects");
    const unauthorized = expect(request).rejects.toMatchObject({ status: 401 });
    setStoredToken("new-account-token");
    finishRequest?.(new Response(JSON.stringify({ message: "Session expired" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    }));

    await unauthorized;
    expect(getStoredToken()).toBe("new-account-token");
  });

  it("clears an expired session token on unauthorized", async () => {
    setStoredToken("expired-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ message: "Session expired" }), {
      status: 401,
      headers: { "Content-Type": "application/json" },
    })));

    await expect(httpFetch("/api/projects")).rejects.toThrow(/sign in again/i);
    expect(getStoredToken()).toBeNull();
  });

  it("renews once for overlapping expired requests and retries both with the new token", async () => {
    setStoredSession({ token: "expired", refreshToken: "refresh-credential" });
    let finishRefresh!: (response: Response) => void;
    const fetch = vi.fn((url: string, options: RequestInit) => {
      if (url.endsWith("/api/auth/refresh")) return new Promise<Response>(resolve => { finishRefresh = resolve; });
      const auth = (options.headers as Record<string, string>).Authorization;
      return Promise.resolve(new Response(JSON.stringify({ success: true }), { status: auth === "Bearer fresh" ? 200 : 401 }));
    });
    vi.stubGlobal("fetch", fetch);
    const first = httpFetch("/api/projects");
    const second = httpFetch("/api/subscription");
    await vi.waitFor(() => expect(finishRefresh).toBeTypeOf("function"));
    finishRefresh(new Response(JSON.stringify({ token: "fresh" })));
    await expect(Promise.all([first, second])).resolves.toEqual([{ success: true }, { success: true }]);
    expect(fetch.mock.calls.filter(([url]) => url.endsWith("/api/auth/refresh"))).toHaveLength(1);
    expect(getStoredToken()).toBe("fresh");
  });

  it("clears both credentials and notifies the UI when refresh is rejected", async () => {
    setStoredSession({ token: "expired", refreshToken: "revoked-refresh" });
    const expired = vi.fn();
    window.addEventListener(AUTH_EXPIRED_EVENT, expired);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 401 })));
    try {
      await expect(httpFetch("/api/projects")).rejects.toMatchObject({ status: 401 });
      expect(getStoredToken()).toBeNull();
      expect(localStorage.getItem("anlyzr_refresh_token")).toBeNull();
      expect(expired).toHaveBeenCalledOnce();
    } finally { window.removeEventListener(AUTH_EXPIRED_EVENT, expired); }
  });

  it("preserves credentials after a temporary refresh outage so the user can retry", async () => {
    setStoredSession({ token: "expired", refreshToken: "valid-refresh" });
    vi.stubGlobal("fetch", vi.fn()
      .mockResolvedValueOnce(new Response("{}", { status: 401 }))
      .mockResolvedValueOnce(new Response("{}", { status: 503 })));
    await expect(httpFetch("/api/projects")).rejects.toMatchObject({ status: 503 });
    expect(getStoredToken()).toBe("expired");
    expect(localStorage.getItem("anlyzr_refresh_token")).toBe("valid-refresh");
  });

  it.each([null, { token: "another-account", refreshToken: "another-refresh" }])(
    "does not restore old credentials after logout or a new login during refresh (%s)", async (nextSession) => {
      setStoredSession({ token: "expired", refreshToken: "old-refresh" });
      let finishRefresh!: (response: Response) => void;
      vi.stubGlobal("fetch", vi.fn((url: string) => url.endsWith("/api/auth/refresh")
        ? new Promise<Response>(resolve => { finishRefresh = resolve; })
        : Promise.resolve(new Response("{}", { status: 401 }))));
      const request = httpFetch("/api/projects");
      const rejected = expect(request).rejects.toMatchObject({ status: 401 });
      await vi.waitFor(() => expect(finishRefresh).toBeTypeOf("function"));
      setStoredSession(nextSession);
      finishRefresh(new Response(JSON.stringify({ token: "old-account-fresh" })));
      await rejected;
      expect(getStoredToken()).toBe(nextSession?.token ?? null);
      expect(localStorage.getItem("anlyzr_refresh_token")).toBe(nextSession?.refreshToken ?? null);
    }
  );

  it("stops after one renewal when the retried request is also unauthorized", async () => {
    setStoredSession({ token: "expired", refreshToken: "refresh" });
    const fetch = vi.fn((url: string) => Promise.resolve(url.endsWith("/api/auth/refresh")
      ? new Response(JSON.stringify({ token: "fresh" })) : new Response("{}", { status: 401 })));
    vi.stubGlobal("fetch", fetch);
    await expect(httpFetch("/api/projects")).rejects.toMatchObject({ status: 401 });
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(getStoredToken()).toBeNull();
  });
});

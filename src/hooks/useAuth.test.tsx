import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useAuth } from "./useAuth";
import { AUTH_EXPIRED_EVENT } from "../services/http/httpClient";
import { activeAuthService } from "../services/serviceFactory";

afterEach(() => vi.restoreAllMocks());

describe("useAuth lifecycle", () => {
  it("updates signed-in state when the HTTP client rejects a session renewal", async () => {
    vi.spyOn(activeAuthService, "getSession").mockResolvedValue({
      user: { id: "signed-in-user", name: "Signed In", email: "user@anlyzr.dev", role: "founder", createdAt: "2026-01-01T00:00:00Z" },
      token: "session-token",
      expiresAt: "2026-12-31T00:00:00Z",
    });

    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.isAuthenticated).toBe(true));

    act(() => window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT)));
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();
  });

  it("handles login, register, logout, and blank-password guards against activeAuthService", async () => {
    vi.spyOn(activeAuthService, "getSession").mockResolvedValue(null);
    const loginSpy = vi.spyOn(activeAuthService, "login").mockResolvedValue({
      user: { id: "u-1", name: "Alex", email: "alex@anlyzr.dev", role: "founder", createdAt: "2026-01-01T00:00:00Z" },
      token: "tok-login",
      expiresAt: "2026-12-31T00:00:00Z",
    });
    const registerSpy = vi.spyOn(activeAuthService, "register").mockResolvedValue({
      user: { id: "u-2", name: "Taylor", email: "taylor@anlyzr.dev", role: "founder", createdAt: "2026-01-01T00:00:00Z" },
      token: "tok-register",
      expiresAt: "2026-12-31T00:00:00Z",
    });
    const logoutSpy = vi.spyOn(activeAuthService, "logout").mockResolvedValue(undefined);

    const { result } = renderHook(() => useAuth());
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.isAuthenticated).toBe(false);

    await expect(result.current.login("alex@anlyzr.dev", "   ")).rejects.toThrow("Password is required.");
    await expect(result.current.register("Taylor", "taylor@anlyzr.dev", "")).rejects.toThrow("Password is required.");
    expect(loginSpy).not.toHaveBeenCalled();
    expect(registerSpy).not.toHaveBeenCalled();

    await act(async () => {
      await result.current.login("alex@anlyzr.dev", "secret-123");
    });
    expect(loginSpy).toHaveBeenCalledWith("alex@anlyzr.dev", "secret-123");
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user?.email).toBe("alex@anlyzr.dev");

    await act(async () => {
      await result.current.logout();
    });
    expect(logoutSpy).toHaveBeenCalledTimes(1);
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.user).toBeNull();

    await act(async () => {
      await result.current.register("Taylor", "taylor@anlyzr.dev", "secret-456");
    });
    expect(registerSpy).toHaveBeenCalledWith("Taylor", "taylor@anlyzr.dev", "secret-456");
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.user?.email).toBe("taylor@anlyzr.dev");
  });
});

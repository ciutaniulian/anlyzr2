import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useAuth } from "./useAuth";
import { AUTH_EXPIRED_EVENT } from "../services/http/httpClient";

vi.mock("../services/serviceFactory", () => ({
  activeAuthService: { getSession: vi.fn(async () => ({ user: { id: "signed-in-user" }, token: "session-token" })) },
}));
afterEach(() => vi.clearAllMocks());

it("updates signed-in state when the HTTP client rejects a session renewal", async () => {
  const { result } = renderHook(() => useAuth());
  await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
  act(() => window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT)));
  expect(result.current.isAuthenticated).toBe(false);
  expect(result.current.user).toBeNull();
});

import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useProjectAccess } from "./useProjectAccess";
import { httpFetch } from "../services/http/httpClient";

vi.mock("../services/http/httpClient", () => ({ httpFetch: vi.fn() }));
afterEach(() => vi.clearAllMocks());

describe("useProjectAccess", () => {
  it("fails closed during account changes and discards an earlier account's response", async () => {
    let complete!: (value: unknown) => void;
    vi.mocked(httpFetch).mockReturnValueOnce(new Promise((resolve) => { complete = resolve; }))
      .mockResolvedValueOnce({ projectId: "shared", owner: false, permissions: ["PROJECT_READ"] });
    const { result, rerender } = renderHook(({ account }) => useProjectAccess("shared", account, false), { initialProps: { account: "first" } });
    expect(result.current.permissions).toEqual([]);
    rerender({ account: "second" });
    await waitFor(() => expect(result.current.permissions).toEqual(["PROJECT_READ"]));
    await act(async () => complete({ projectId: "shared", owner: true, permissions: ["PROJECT_READ", "PROJECT_WRITE"] }));
    expect(result.current.owner).toBe(false);
    expect(result.current.permissions).toEqual(["PROJECT_READ"]);
  });

  it("refreshes capabilities on focus and removes old grants if the request fails", async () => {
    vi.mocked(httpFetch).mockResolvedValueOnce({ projectId: "shared", owner: false, permissions: ["PROJECT_READ", "OUTREACH_SEND"] })
      .mockRejectedValueOnce(new Error("Membership revoked"));
    const { result } = renderHook(() => useProjectAccess("shared", "member", false));
    await waitFor(() => expect(result.current.permissions).toContain("OUTREACH_SEND"));
    act(() => window.dispatchEvent(new Event("focus")));
    await waitFor(() => expect(result.current.permissions).toEqual([]));
    expect(result.current.error).toMatch(/permissions/);
  });
});

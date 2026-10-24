import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useResearchStatus } from "./useResearchStatus";
import { httpFetch } from "../services/http/httpClient";

vi.mock("../services/serviceFactory", () => ({ usesMockServices: false }));
vi.mock("../services/http/httpClient", () => ({ httpFetch: vi.fn() }));

it("uses authenticated server configuration and recovers from a failed check", async () => {
  const fetch = vi.mocked(httpFetch);
  fetch.mockRejectedValueOnce(new Error("Backend unreachable"))
    .mockResolvedValueOnce({ state: "configured", externalAvailable: true, syntheticAvailable: true });
  const { result } = renderHook(useResearchStatus);
  await waitFor(() => expect(result.current.error).toBe("Backend unreachable"));
  expect(result.current.status).toBeNull();
  act(() => result.current.refresh());
  await waitFor(() => expect(result.current.status?.state).toBe("configured"));
  expect(result.current.error).toBeNull();
  expect(fetch).toHaveBeenCalledWith("/api/research/status", expect.objectContaining({ signal: expect.any(AbortSignal) }));
});

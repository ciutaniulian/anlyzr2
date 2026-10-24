import { renderHook, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useDeploymentCapabilities } from "./useDeploymentCapabilities";
import { httpFetch } from "../services/http/httpClient";

vi.mock("../services/serviceFactory", () => ({ usesMockServices: false }));
vi.mock("../services/http/httpClient", () => ({ httpFetch: vi.fn() }));

describe("deployment capabilities", () => {
  beforeEach(() => vi.resetAllMocks());

  it("keeps optional actions disabled when the server cannot confirm availability", async () => {
    vi.mocked(httpFetch).mockRejectedValue(new Error("offline"));
    const { result } = renderHook(() => useDeploymentCapabilities());
    expect(result.current).toEqual({ billingEnabled: false, registrationEnabled: false, emailFlowsEnabled: false });
    await waitFor(() => expect(httpFetch).toHaveBeenCalledWith("/api/capabilities"));
    expect(result.current.billingEnabled).toBe(false);
  });

  it("uses the server policy instead of enabling billing or account recovery from browser settings", async () => {
    vi.mocked(httpFetch).mockResolvedValue({ billingEnabled: false, registrationEnabled: true, emailFlowsEnabled: false });
    const { result } = renderHook(() => useDeploymentCapabilities());
    await waitFor(() => expect(result.current.registrationEnabled).toBe(true));
    expect(result.current.billingEnabled).toBe(false);
    expect(result.current.emailFlowsEnabled).toBe(false);
  });
});

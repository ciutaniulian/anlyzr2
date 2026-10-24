import { afterEach, describe, expect, it, vi } from "vitest";
import { httpAuthService } from "./http/httpAuthService";
import { httpProjectService } from "./http/httpProjectService";
import { httpPublicValidationService } from "./http/httpPublicValidationService";
import { httpSubscriptionService } from "./http/httpSubscriptionService";
import { mockAuthService } from "./mock/authService";
import { mockPublicValidationService } from "./mock/publicValidationService";
import { activeAuthService, activeProjectService, activePublicValidationService, appMode, mockProjectService, selectProjectService, usesMockServices } from "./serviceFactory";

describe("Service Factory Selection Wiring", () => {
  afterEach(() => vi.restoreAllMocks());

  it("uses mock services only in explicit test mode", () => {
    expect(appMode).toBe("test");
    expect(usesMockServices).toBe(true);
    expect(activeAuthService).toBe(mockAuthService);
    expect(activeProjectService).toBe(mockProjectService);
    expect(activePublicValidationService).toBe(mockPublicValidationService);
    expect(httpAuthService).toBeDefined();
    expect(httpProjectService).toBeDefined();
    expect(httpPublicValidationService).toBeDefined();
    expect(httpSubscriptionService).toBeDefined();
  });

  it("uses HTTP services in production and surfaces backend outages without mock success", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("Failed to fetch"));
    const productionService = selectProjectService("production");

    expect(productionService).toBe(httpProjectService);
    expect(selectProjectService("demo")).toBe(mockProjectService);
    expect(selectProjectService("test")).toBe(mockProjectService);
    await expect(productionService.listProjects()).rejects.toThrow("Failed to connect to backend");
    await expect(productionService.getProject("project-1")).rejects.toThrow("Failed to connect to backend");
    await expect(productionService.createProject({ idea: "An idea", targetCustomer: "A customer" }))
      .rejects.toThrow("Failed to connect to backend");
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it("returns null for a genuinely missing HTTP project", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify({ message: "Project not found" }), {
      status: 404,
      headers: { "Content-Type": "application/json" },
    }));

    await expect(selectProjectService("production").getProject("missing")).resolves.toBeNull();
  });
});

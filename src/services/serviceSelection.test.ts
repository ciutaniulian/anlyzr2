import { describe, expect, it } from "vitest";
import { httpAuthService } from "./http/httpAuthService";
import { httpProjectService } from "./http/httpProjectService";
import { httpPublicValidationService } from "./http/httpPublicValidationService";
import { httpSubscriptionService } from "./http/httpSubscriptionService";
import { mockAuthService } from "./mock/authService";
import { mockPublicValidationService } from "./mock/publicValidationService";
import { activeAuthService, activeProjectService, activePublicValidationService, appMode, mockProjectService, usesMockServices } from "./serviceFactory";

describe("Service Factory Selection Wiring", () => {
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
});

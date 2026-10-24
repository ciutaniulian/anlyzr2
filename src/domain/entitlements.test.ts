import { describe, expect, it } from "vitest";
import { FEATURE_ENTITLEMENTS, hasFeatureAccess } from "./entitlements";

describe("feature entitlement truth", () => {
  it("enables collaboration only on Team", () => {
    for (const tier of ["free", "builder", "pro"] as const) {
      expect(hasFeatureAccess(tier, "team_collaboration")).toBe(false);
    }
    expect(hasFeatureAccess("team", "team_collaboration")).toBe(true);
    expect(FEATURE_ENTITLEMENTS.team_collaboration.description).toMatch(/invite members.*shared Team workspace/i);
  });

  it("describes research runs as bounded by daily credits", () => {
    expect(FEATURE_ENTITLEMENTS.research_unlimited.description).toMatch(/daily credit allowance/i);
  });
});

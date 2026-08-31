import { describe, expect, it } from "vitest";
import type { BusinessCategory } from "./demand";
import { buildValidationRoute, getValidationStrategy } from "./validationStrategy";

const ALL_CATEGORIES: BusinessCategory[] = [
  "b2b_saas",
  "b2b_service",
  "b2c_application",
  "marketplace",
  "local_business",
  "ecommerce",
  "developer_tool",
  "creator_product",
  "platform",
];

describe("Validation Strategy Module", () => {
  it("provides comprehensive strategy mapping for every valid BusinessCategory", () => {
    expect(ALL_CATEGORIES).toHaveLength(9);

    for (const category of ALL_CATEGORIES) {
      const profile = getValidationStrategy(category);
      expect(profile).toBeDefined();
      expect(profile.category).toBe(category);
      expect(profile.label).toBeTruthy();
      expect(profile.strategy).toBeTruthy();
      expect(profile.recommendedTests.length).toBeGreaterThan(0);
      expect(profile.primaryMethod).toBeTruthy();
      expect(profile.primarySignal).toBeTruthy();
      expect(profile.cycleTime).toBeTruthy();
      expect(typeof profile.supportsProspectWorkflow).toBe("boolean");
      expect(profile.defaultCta).toBeTruthy();
      expect(profile.defaultPricing).toBeTruthy();
      expect(profile.diagnosisRecommendation("test segment")).toContain("test segment");

      const route = buildValidationRoute(category);
      expect(route.category).toBe(category);
      expect(route.label).toBe(profile.label);
      expect(route.strategy).toBe(profile.strategy);
      expect(route.recommendedTests).toEqual(profile.recommendedTests);
    }
  });

  it("differentiates B2B vs B2C vs developer vs marketplace prospect workflow requirements", () => {
    expect(getValidationStrategy("b2b_saas").supportsProspectWorkflow).toBe(true);
    expect(getValidationStrategy("b2b_service").supportsProspectWorkflow).toBe(true);
    expect(getValidationStrategy("developer_tool").supportsProspectWorkflow).toBe(true);
    expect(getValidationStrategy("marketplace").supportsProspectWorkflow).toBe(true);
    expect(getValidationStrategy("platform").supportsProspectWorkflow).toBe(true);

    expect(getValidationStrategy("b2c_application").supportsProspectWorkflow).toBe(false);
    expect(getValidationStrategy("ecommerce").supportsProspectWorkflow).toBe(false);
    expect(getValidationStrategy("creator_product").supportsProspectWorkflow).toBe(false);
  });
});

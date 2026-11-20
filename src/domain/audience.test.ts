import { describe, expect, it } from "vitest";
import { formatIcpAudience, isGenericAudience, resolveAudienceLabel } from "./audience";

describe("audience resolution", () => {
  it("detects blank, generic placeholder, and geography-only audience strings", () => {
    expect(isGenericAudience("")).toBe(true);
    expect(isGenericAudience("   ")).toBe(true);
    expect(isGenericAudience("Target audience")).toBe(true);
    expect(isGenericAudience("Target customers")).toBe(true);
    expect(isGenericAudience("Current customers")).toBe(true);
    expect(isGenericAudience("Target buyers")).toBe(true);
    expect(isGenericAudience("Target audience · Europe", "Europe")).toBe(true);
    expect(isGenericAudience("Europe", "Europe")).toBe(true);
    expect(isGenericAudience("Construction Controllers")).toBe(false);
    expect(isGenericAudience("VP of Engineering in DevTools")).toBe(false);
  });

  it("formats concise ICP audience labels from buyerRole, industries, and companySize", () => {
    expect(
      formatIcpAudience({
        buyerRole: "VP of Engineering",
        industries: ["DevTools", "B2B SaaS"],
      }),
    ).toBe("VP of Engineering in DevTools");

    expect(
      formatIcpAudience({
        buyerRole: "DevOps Directors",
        industries: [],
      }),
    ).toBe("DevOps Directors");

    expect(
      formatIcpAudience({
        buyerRole: "Target audience",
        industries: ["Healthcare"],
        companySize: "50-200 employees",
      }),
    ).toBe("50-200 employees Healthcare teams");
  });

  it("resolves specific targetCustomer first and falls back to ICP when targetCustomer is generic", () => {
    expect(
      resolveAudienceLabel({
        targetCustomer: "Clinic Practice Managers",
        icp: { buyerRole: "Chief Medical Officer", industries: ["Healthcare"] },
      }),
    ).toBe("Clinic Practice Managers");

    expect(
      resolveAudienceLabel({
        targetCustomer: "Target audience",
        icp: { buyerRole: "Head of Finance / CFO", industries: ["B2B SaaS"] },
      }),
    ).toBe("Head of Finance / CFO in B2B SaaS");

    expect(
      resolveAudienceLabel({
        targetCustomer: "Europe",
        geography: "Europe",
        icp: { buyerRole: "Compliance Lead", industries: ["FinTech"], geography: "Europe" },
      }),
    ).toBe("Compliance Lead in FinTech");
  });
});

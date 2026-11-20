import { describe, it, expect } from "vitest";
import { normalizeProject } from "./projectNormalization";
import type { BusinessProject } from "./project";

describe("normalizeProject", () => {
  it("normalizes an empty or minimal backend project DTO without throwing", () => {
    const rawBackendProject = {
      id: "proj-bare-1",
      name: "Autonomous AI Agent",
      originalIdea: "AI sales agent for enterprise SaaS",
      targetCustomer: "VP of Sales",
      stage: "idea" as const,
      decision: "research_more" as const,
      confidence: 42,
      health: "unknown" as const,
    };

    const normalized = normalizeProject(rawBackendProject as Partial<BusinessProject>);

    expect(normalized.id).toBe("proj-bare-1");
    expect(normalized.name).toBe("Autonomous AI Agent");
    expect(normalized.currentHypothesis).toBeDefined();
    expect(normalized.currentHypothesis.statement).toBe("Target buyers will value and commit to Autonomous AI Agent");
    expect(normalized.currentHypothesis.category).toBe("demand");
    expect(normalized.hypotheses).toHaveLength(1);
    expect(normalized.evidence).toEqual([]);
    expect(normalized.experiments).toEqual([]);
    expect(normalized.claims).toEqual([]);
    expect(normalized.sources).toEqual([]);
    expect(normalized.branches).toEqual([]);
    expect(normalized.prospects).toEqual([]);
    expect(normalized.campaigns).toEqual([]);
    expect(normalized.outreachMessages).toEqual([]);
    expect(normalized.marketingIterations).toEqual([]);
    expect(normalized.metrics).toEqual([]);
    expect(normalized.timeline).toEqual([]);
    expect(normalized.market).toBeDefined();
    expect(normalized.market.unresolvedQuestions).toEqual(["Will VP of Sales pay for this solution?"]);
    expect(normalized.customer).toBeDefined();
    expect(normalized.customer.icp).toBe("VP of Sales");
    expect(normalized.risks).toEqual([]);
    expect(normalized.economics).toBeDefined();
    expect(normalized.validationRoute).toBeDefined();
  });

  it("handles null or undefined input safely", () => {
    const normalized = normalizeProject(null);
    expect(normalized).toBeDefined();
    expect(normalized.name).toBe("Untitled Project");
    expect(normalized.targetCustomer).toBe("Operations & Product Lead");
    expect(normalized.currentHypothesis).toBeDefined();
    expect(normalized.evidence).toEqual([]);
    expect(normalized.experiments).toEqual([]);
  });

  it("replaces generic targetCustomer with structured ICP audience when normalizing legacy DTOs", () => {
    const normalized = normalizeProject({
      id: "proj-legacy-1",
      name: "Legacy SaaS",
      targetCustomer: "Target audience · Europe",
      analysisContext: {
        subjectType: "IDEA",
        subjectDescription: "Automated compliance checks",
        primaryGoal: "VALIDATE_DEMAND",
        geography: "Europe",
      },
      icp: {
        industries: ["FinTech"],
        companySize: "50-200 employees",
        geography: "Europe",
        revenueRange: "$5M-$20M",
        technologySignals: [],
        triggerSignals: [],
        likelyPain: "Manual audits",
        buyerRole: "VP of Compliance",
      },
    });

    expect(normalized.targetCustomer).toBe("VP of Compliance in FinTech");
    expect(normalized.customer.icp).toBe("VP of Compliance in FinTech");
    expect(normalized.market.unresolvedQuestions).toEqual([
      "Will VP of Compliance in FinTech pay for this solution?",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import { evaluateProjectVerdict } from "./verdictEngine";
import { validateProjectIntegrity } from "./projectIntegrity";
import type { BusinessProject } from "./project";

describe("Domain Engine: verdictEngine & projectIntegrity", () => {
  const baseProject: BusinessProject = {
    id: "proj-test-1",
    name: "Test Validation Engine",
    originalIdea: "AI testing tool",
    targetCustomer: "QA Engineers",
    currentHypothesis: {
      id: "hyp-1",
      projectId: "proj-test-1",
      category: "problem",
      statement: "QA teams spend 10h/week on manual test updates",
      targetCustomer: "QA Engineers",
      status: "untested",
      confidence: 20,
      supportingEvidenceIds: [],
      contradictingEvidenceIds: [],
      relatedExperimentIds: [],
      unresolvedQuestion: "Do QA teams actually have budget to solve this?",
    },
    hypotheses: [
      {
        id: "hyp-1",
        projectId: "proj-test-1",
        category: "problem",
        statement: "QA teams spend 10h/week on manual test updates",
        targetCustomer: "QA Engineers",
        status: "untested",
        confidence: 20,
        supportingEvidenceIds: [],
        contradictingEvidenceIds: [],
        relatedExperimentIds: [],
        unresolvedQuestion: "Do QA teams actually have budget to solve this?",
      },
    ],
    stage: "idea",
    decision: "test_demand",
    confidence: 20,
    evidenceStrength: [],
    health: "unknown",
    validationRoute: {
      category: "b2b_saas",
      label: "Outreach & Interview",
      strategy: "Direct B2B ICP outreach",
      recommendedTests: ["Cold email batch", "10 min interview"],
    },
    market: {
      description: "Market analysis",
      maturity: "growing",
      trendDirection: "up",
      signals: [],
      risks: [],
      segmentAttractiveness: 80,
      unresolvedQuestions: ["Budget availability"],
    },
    customer: {
      icp: "QA Managers",
      pains: ["Manual regression tests"],
      alternatives: ["Selenium"],
      urgency: "high",
      buyer: "VP Engineering",
      user: "QA Lead",
      willingnessToPay: "$500/mo",
      buyingTriggers: ["Failed release"],
      objections: ["Security approval"],
    },
    competitors: [],
    risks: [],
    economics: {
      pricingHypotheses: ["$500/mo"],
      estimatedCac: "$2000",
      estimatedLtv: "$12000",
      grossMarginAssumption: "85%",
      paybackAssumption: "4 months",
      usageCost: "$20",
      willingnessToPaySignals: ["High pain"],
    },
    claims: [],
    evidence: [],
    sources: [],
    experiments: [],
    landingPages: [],
    prospects: [],
    outreachMessages: [],
    campaigns: [],
    replyInsights: [],
    branches: [],
    marketingIterations: [],
    metrics: [],
    timeline: [],
    updatedAt: new Date().toISOString(),
    synthetic: true,
  };

  it("passes integrity check for valid scoped project", () => {
    const errors = validateProjectIntegrity(baseProject);
    expect(errors).toHaveLength(0);
  });

  it("detects un-scoped child entity and broken referential evidence link", () => {
    const brokenProject: BusinessProject = {
      ...baseProject,
      evidence: [
        {
          id: "ev-1",
          projectId: "OTHER-PROJECT-ID", // wrong project ID!
          claimId: "claim-1",
          summary: "Broken evidence",
          sourceId: "non-existent-source",
          status: "verified",
          strength: "strong",
          dimension: "demand",
          capturedAt: new Date().toISOString(),
        },
      ],
      replyInsights: [
        {
          id: "reply-1",
          label: "price_concern",
          count: 3,
          evidenceId: "ev-non-existent", // broken link!
        },
      ],
    };

    const errors = validateProjectIntegrity(brokenProject);
    expect(errors.length).toBeGreaterThanOrEqual(2);
    expect(errors.some((e) => e.field === "projectId")).toBe(true);
    expect(errors.some((e) => e.field === "evidenceId")).toBe(true);
  });

  it("evaluates verdict as research_more for empty project evidence", () => {
    const result = evaluateProjectVerdict(baseProject);
    expect(result.decision).toBe("research_more");
    expect(result.provenance.nextRecommendedAction).toContain("Run mock research");
  });

  it("evaluates verdict as BUILD when strong positive evidence and WTP exist", () => {
    const strongProject: BusinessProject = {
      ...baseProject,
      stage: "demand_testing",
      sources: [
        {
          id: "src-1",
          projectId: baseProject.id,
          title: "Interview Transcript",
          type: "interview",
          publisher: "Direct Lead",
          capturedAt: new Date().toISOString(),
          status: "verified",
          note: "Customer confirmed $10k annual budget",
        },
      ],
      evidence: [
        {
          id: "ev-wtp-1",
          projectId: baseProject.id,
          claimId: "cl-1",
          summary: "Confirmed willingness to pay $800/mo",
          sourceId: "src-1",
          status: "verified",
          strength: "strong",
          dimension: "willingness_to_pay",
          capturedAt: new Date().toISOString(),
        },
        {
          id: "ev-demand-1",
          projectId: baseProject.id,
          claimId: "cl-1",
          summary: "3 QA teams requested early access pilot",
          sourceId: "src-1",
          status: "verified",
          strength: "strong",
          dimension: "demand",
          capturedAt: new Date().toISOString(),
        },
        {
          id: "ev-demand-2",
          projectId: baseProject.id,
          claimId: "cl-1",
          summary: "High urgency problem confirmed",
          sourceId: "src-1",
          status: "verified",
          strength: "strong",
          dimension: "customer_problem",
          capturedAt: new Date().toISOString(),
        },
      ],
      experiments: [
        {
          id: "exp-1",
          projectId: baseProject.id,
          type: "outreach",
          status: "complete",
          hypothesis: "Outreach test",
          method: "Cold email",
          audience: "QA Leads",
          expectedOutcome: "2 calls",
          actualOutcome: "5 calls booked",
          metrics: [],
          evidenceGenerated: ["ev-wtp-1", "ev-demand-1"],
        },
      ],
    };

    const result = evaluateProjectVerdict(strongProject);
    expect(result.decision).toBe("build");
    expect(result.confidence).toBeGreaterThanOrEqual(70);
    expect(result.provenance.strongestSupport).toContain("willingness to pay");
  });
});

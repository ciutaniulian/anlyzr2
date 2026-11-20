import { describe, expect, it } from "vitest";
import type { Evidence, Source } from "../evidence";
import type { BusinessProject } from "../project";
import { mockProjects } from "../../mocks/mockProjects";
import { evaluateProjectVerdict } from "../verdictEngine";
import {
  calculateDimensionCertainty,
  computeProjectDimensionScores,
  DESK_RESEARCH_CERTAINTY_CAP,
  resolveEvidenceProvenance,
} from "./certaintyEngine";

describe("Data Provenance & Certainty Engine (Feature 4.4)", () => {
  it("classifies Desk Research vs Real Observed evidence accurately", () => {
    const deskSource: Source = {
      id: "src-desk",
      projectId: "p1",
      title: "Competitor Pricing Scrape",
      type: "market_report",
      publisher: "Gartner",
      capturedAt: "2026-10-01T00:00:00Z",
      status: "retrieved",
      note: "Desk market benchmark",
    };
    const deskEvidence: Evidence = {
      id: "ev-desk",
      projectId: "p1",
      claimId: "cl-1",
      summary: "Report estimates 20% market CAGR",
      sourceId: "src-desk",
      status: "retrieved",
      strength: "strong",
      dimension: "market",
      capturedAt: "2026-10-01T00:00:00Z",
    };
    expect(resolveEvidenceProvenance(deskEvidence, deskSource)).toBe("desk_research");

    const realSource: Source = {
      id: "src-real",
      projectId: "p1",
      title: "Stripe Payment Webhook",
      type: "analytics_event",
      publisher: "Stripe",
      capturedAt: "2026-10-02T00:00:00Z",
      status: "verified",
      note: "Verified pilot deposit",
      kind: "committed_value",
    };
    const realEvidence: Evidence = {
      id: "ev-real",
      projectId: "p1",
      claimId: "cl-2",
      summary: "Customer paid $490/mo pilot deposit",
      sourceId: "src-real",
      status: "verified",
      strength: "strong",
      dimension: "willingness_to_pay",
      capturedAt: "2026-10-02T00:00:00Z",
      kind: "committed_value",
    };
    expect(resolveEvidenceProvenance(realEvidence, realSource)).toBe("real_observed");
  });

  it("caps dimension certainty at 70% when only Desk Research evidence exists", () => {
    const deskSources: Source[] = [
      {
        id: "src-d1",
        projectId: "p1",
        title: "Market Report 1",
        type: "market_report",
        publisher: "Analyst",
        capturedAt: "2026-10-01T00:00:00Z",
        status: "retrieved",
        note: "Report",
      },
      {
        id: "src-d2",
        projectId: "p1",
        title: "Synthetic Persona Study",
        type: "dataset",
        publisher: "AI Persona",
        capturedAt: "2026-10-01T00:00:00Z",
        status: "synthetic",
        note: "Simulated",
      },
    ];

    const deskEvidence: Evidence[] = [
      {
        id: "ev-d1",
        projectId: "p1",
        claimId: "cl-1",
        summary: "Strong desk report signal 1",
        sourceId: "src-d1",
        status: "retrieved",
        strength: "strong",
        dimension: "demand",
        capturedAt: "2026-10-01T00:00:00Z",
        kind: "external_research",
      },
      {
        id: "ev-d2",
        projectId: "p1",
        claimId: "cl-2",
        summary: "Strong synthetic signal 2",
        sourceId: "src-d2",
        status: "synthetic",
        strength: "strong",
        dimension: "demand",
        capturedAt: "2026-10-01T00:00:00Z",
        kind: "assumption",
      },
      {
        id: "ev-d3",
        projectId: "p1",
        claimId: "cl-3",
        summary: "Strong inferred signal 3",
        sourceId: "src-d1",
        status: "inferred",
        strength: "strong",
        dimension: "demand",
        capturedAt: "2026-10-01T00:00:00Z",
      },
      {
        id: "ev-d4",
        projectId: "p1",
        claimId: "cl-4",
        summary: "Strong scraped competitor signal 4",
        sourceId: "src-d1",
        status: "discovered",
        strength: "strong",
        dimension: "demand",
        capturedAt: "2026-10-01T00:00:00Z",
      },
    ];

    const score = calculateDimensionCertainty("demand", deskEvidence, deskSources, 50);
    expect(score).toBe(DESK_RESEARCH_CERTAINTY_CAP);
    expect(score).toBeLessThanOrEqual(70);
  });

  it("allows dimension certainty above 70% only when Real Observed behavioral evidence is present", () => {
    const sources: Source[] = [
      {
        id: "src-real-1",
        projectId: "p1",
        title: "Inbound Founder Reply",
        type: "outreach_reply",
        publisher: "Northline Builders",
        capturedAt: "2026-10-02T00:00:00Z",
        status: "verified",
        note: "Signed LOI / pilot request",
      },
    ];

    const evidence: Evidence[] = [
      {
        id: "ev-r1",
        projectId: "p1",
        claimId: "cl-1",
        summary: "Controller booked pilot onboarding",
        sourceId: "src-real-1",
        status: "verified",
        strength: "strong",
        dimension: "demand",
        capturedAt: "2026-10-02T00:00:00Z",
        kind: "observed_behavior",
      },
      {
        id: "ev-r2",
        projectId: "p1",
        claimId: "cl-2",
        summary: "Second controller signed LOI",
        sourceId: "src-real-1",
        status: "verified",
        strength: "strong",
        dimension: "demand",
        capturedAt: "2026-10-02T00:00:00Z",
        kind: "committed_value",
      },
    ];

    const score = calculateDimensionCertainty("demand", evidence, sources, 45);
    expect(score).toBeGreaterThan(70);
  });

  it("enforces the 70% Desk Research cap across computeProjectDimensionScores and evaluateProjectVerdict", () => {
    const deskOnlyProject: BusinessProject = {
      ...mockProjects[1],
      evidenceStrength: [
        { dimension: "market", score: 85, evidenceIds: [], unresolvedQuestion: "Needs real verification" },
      ],
      evidence: [
        {
          id: "ev-desk-a",
          projectId: "proj-b2b",
          claimId: "cl-a",
          summary: "Market scrape A",
          sourceId: "src-desk-a",
          status: "retrieved",
          strength: "strong",
          dimension: "demand",
          capturedAt: "2026-10-01T00:00:00Z",
          kind: "external_research",
        },
        {
          id: "ev-desk-b",
          projectId: "proj-b2b",
          claimId: "cl-b",
          summary: "Market scrape B",
          sourceId: "src-desk-a",
          status: "synthetic",
          strength: "strong",
          dimension: "demand",
          capturedAt: "2026-10-01T00:00:00Z",
          kind: "assumption",
        },
        {
          id: "ev-desk-c",
          projectId: "proj-b2b",
          claimId: "cl-c",
          summary: "Market scrape C",
          sourceId: "src-desk-a",
          status: "inferred",
          strength: "strong",
          dimension: "demand",
          capturedAt: "2026-10-01T00:00:00Z",
        },
      ],
      sources: [
        {
          id: "src-desk-a",
          projectId: "proj-b2b",
          title: "Industry Market Report",
          type: "market_report",
          publisher: "Research Firm",
          capturedAt: "2026-10-01T00:00:00Z",
          status: "retrieved",
          note: "Desk research",
        },
      ],
      replyInsights: [],
      experiments: [],
    };

    const dimScores = computeProjectDimensionScores(deskOnlyProject);
    for (const dim of dimScores) {
      expect(dim.score).toBeLessThanOrEqual(70);
    }

    const verdict = evaluateProjectVerdict(deskOnlyProject);
    expect(verdict.confidence).toBeLessThanOrEqual(70);
  });

  it("handles unknown or missing evidence dimensions without throwing", () => {
    const projectWithUnknownDims = {
      evidenceStrength: [
        {
          dimension: "custom_dimension" as Evidence["dimension"],
          score: 40,
          evidenceIds: [],
          unresolvedQuestion: "",
        },
      ],
      evidence: [
        {
          id: "ev-unknown",
          projectId: "proj-1",
          claimId: "cl-1",
          summary: "Unmapped backend dimension",
          sourceId: "src-1",
          status: "retrieved" as const,
          strength: "medium" as const,
          dimension: undefined as unknown as Evidence["dimension"],
          capturedAt: "2026-10-01T00:00:00Z",
        },
      ],
      sources: [],
    };

    const dimScores = computeProjectDimensionScores(projectWithUnknownDims);
    expect(dimScores).toHaveLength(1);
    expect(dimScores[0].unresolvedQuestion).toContain("custom dimension");
  });
});

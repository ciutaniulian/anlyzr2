import { describe, it, expect, beforeEach, vi } from "vitest";
import {
  SyntheticResearchProvider,
  VerifiedEvidenceProvider,
  getResearchProvider,
} from "./researchProvider";
import { createProject, runResearch, addEvidence, getProject } from "../mock/projectService";

let projectId: string;

beforeEach(async () => {
  // Create a fresh project for each test using the mock service
  const project = await createProject({
    idea: "Automated validation for B2B founders",
    targetCustomer: "Seed-stage B2B SaaS Founders",
    categoryHint: "developer_tools",
  });
  projectId = project.id;
});

describe("Research Provider Truthfulness & Provenance Rules", () => {
  it("VerifiedEvidenceProvider never creates fabricated sources, claims, or evidence records", async () => {
    const project = (await getProject(projectId))!;
    expect(project).not.toBeNull();

    const provider = new VerifiedEvidenceProvider();
    expect(provider.isSynthetic).toBe(false);

    const result = await provider.executeResearch(project);

    // Invariant: Zero fabricated sources, claims, or evidence
    expect(result.sources).toEqual([]);
    expect(result.claims).toEqual([]);
    expect(result.evidence).toEqual([]);
    expect(result.isSynthetic).toBe(false);
    expect(result.requiresUserSources).toBe(true);
    expect(result.status).toBe("requires_user_sources");
    expect(result.guidanceMessage).toContain("No external verification connector is currently linked");
  });

  it("SyntheticResearchProvider strictly labels all outputs as synthetic", async () => {
    const project = (await getProject(projectId))!;
    expect(project).not.toBeNull();

    const provider = new SyntheticResearchProvider();
    expect(provider.isSynthetic).toBe(true);

    const result = await provider.executeResearch(project);

    expect(result.isSynthetic).toBe(true);
    expect(result.status).toBe("synthetic");
    expect(result.sources.length).toBeGreaterThan(0);
    expect(result.claims.length).toBeGreaterThan(0);
    expect(result.evidence.length).toBeGreaterThan(0);

    // Every item must be marked synthetic
    result.sources.forEach((s) => expect(s.status).toBe("synthetic"));
    result.claims.forEach((c) => expect(c.status).toBe("synthetic"));
    result.evidence.forEach((e) => expect(e.status).toBe("synthetic"));
    expect(result.disclaimer).toContain("AI-generated market synthesis");
  });

  it("makes existing-business research subject and goal aware without relabeling user context as public evidence", async () => {
    const project = await createProject({
      idea: "Managed accounting services",
      targetCustomer: "Romanian SMEs",
      subjectType: "EXISTING_BUSINESS",
      businessName: "Ledgerly",
      website: "https://ledgerly.example",
      primaryGoal: "FIND_GROWTH_OPPORTUNITIES",
    });
    const result = await new SyntheticResearchProvider().executeResearch(project);

    expect(result.sources[0].title).toContain("Business Synthesis: Ledgerly");
    expect(result.claims[0].text).toContain("find growth opportunities");
    expect(project.sources[0].status).toBe("user_supplied");
  });

  it("getResearchProvider returns correct provider instances", () => {
    expect(() => getResearchProvider("tavily")).toThrow("authenticated backend");
    expect(getResearchProvider("verified")).toBeInstanceOf(VerifiedEvidenceProvider);
    expect(getResearchProvider("synthetic")).toBeInstanceOf(SyntheticResearchProvider);
    expect(getResearchProvider(undefined)).toBeInstanceOf(SyntheticResearchProvider);
  });

  it("rejects legacy browser Tavily selection without reading keys or contacting the provider", () => {
    const keyRead = vi.spyOn(Storage.prototype, "getItem");
    const fetch = vi.spyOn(globalThis, "fetch");
    try {
      expect(() => getResearchProvider("tavily")).toThrow("authenticated backend");
      expect(keyRead).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      keyRead.mockRestore();
      fetch.mockRestore();
    }
  });

  it("runResearch with verified provider does not persist fabricated claims or sources", async () => {
    const project = (await getProject(projectId))!;
    expect(project).not.toBeNull();

    const initialSourceCount = project.sources.length;
    const initialEvidenceCount = project.evidence.length;

    const updated = await runResearch(project.id, { provider: "verified" });

    // Sources and evidence counts must not increase from fabricated data
    expect(updated.sources.length).toBe(initialSourceCount);
    expect(updated.evidence.length).toBe(initialEvidenceCount);

    // Timeline must record that user sources are required, NOT fake findings
    const latestTimeline = updated.timeline[0];
    expect(latestTimeline.label).toContain("user sources required");
  });

  it("keeps a user-supplied interview distinct from independently verified evidence", async () => {
    const project = (await getProject(projectId))!;
    expect(project).not.toBeNull();

    const updated = await addEvidence(project.id, {
      sourceTitle: "Direct Interview with VP of Engineering",
      sourceType: "interview",
      sourcePublisher: "Acme Corp Tech Leadership",
      sourceUrl: "https://internal.notes/interview-01",
      claimText: "Engineering teams spend 15 hrs/week manually verifying compliance",
      summary: "VP confirmed acute manual bottleneck during interview session.",
      dimension: "customer_problem",
      strength: "strong",
      status: "verified",
    });

    const newEvidence = updated.evidence[0];
    expect(newEvidence.status).toBe("user_supplied");
    expect(newEvidence.kind).toBe("customer_statement");
    expect(newEvidence.strength).toBe("strong");

    const newSource = updated.sources[0];
    expect(newSource.status).toBe("user_supplied");
    expect(newSource.publisher).toBe("Acme Corp Tech Leadership");
  });
});

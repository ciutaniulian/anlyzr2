import { beforeEach, describe, expect, it } from "vitest";
import {
  approveCampaign,
  createBranch,
  createProject,
  createProspect,
  discoverProspects,
  listProjects,
  resetMockState,
  runResearch,
  startAutonomousValidation,
  updateSubscription,
} from "./projectService";
import { pivotDraftPayload } from "../pivotBranch";

describe("projectService", () => {
  beforeEach(() => {
    resetMockState();
  });

  it("lists seeded mock scenarios", async () => {
    const projects = await listProjects();
    expect(projects).toHaveLength(5);
    expect(projects.some((project) => project.id === "proj-b2b")).toBe(true);
  });

  it("creates a project from a draft and labels it synthetic", async () => {
    const project = await createProject({ idea: "AI scheduling for dental clinics", targetCustomer: "Small dental offices" });
    expect(project.synthetic).toBe(true);
    expect(project.stage).toBe("idea");
    expect(project.currentHypothesis.statement).toContain("Small dental offices");
    expect(project.currentHypothesis.riskiest).toBe(true);
    expect(project.experiments[0].hypothesisId).toBe(project.currentHypothesis.id);
    expect(project.experiments[0].decisionRule).toMatchObject({ successThreshold: 3, failureThreshold: 0, minimumSampleSize: 10 });
  });

  it("keeps legacy idea drafts as IDEA projects", async () => {
    const project = await createProject({ idea: "An idea with no new fields", targetCustomer: "Early adopters" });
    expect(project.analysisContext?.subjectType).toBe("IDEA");
    expect(project.analysisContext?.primaryGoal).toBe("VALIDATE_DEMAND");
  });

  it("normalizes existing-business context and labels its website user supplied", async () => {
    const project = await createProject({
      idea: "Analytics platform for retail teams",
      targetCustomer: "Retail operators",
      subjectType: "EXISTING_BUSINESS",
      businessName: "Northstar Retail",
      website: "https://northstar.example",
      geography: "Romania",
      primaryGoal: "ENTER_NEW_MARKET",
    });

    expect(project.name).toBe("Northstar Retail");
    expect(project.analysisContext).toMatchObject({ subjectType: "EXISTING_BUSINESS", primaryGoal: "ENTER_NEW_MARKET", geography: "Romania" });
    expect(project.sources[0]).toMatchObject({ url: "https://northstar.example", status: "user_supplied" });
  });

  it("fails project creation for the mock failure trigger", async () => {
    await expect(createProject({ idea: "fail this", targetCustomer: "operators" })).rejects.toThrow(/narrower customer segment/i);
  });

  it("updates research and campaign state through async contracts", async () => {
    const researched = await runResearch("proj-fresh", { provider: "synthetic" });
    expect(researched.confidence).toBeGreaterThanOrEqual(46);
    expect(researched.timeline[0].label).toMatch(/(Synthetic|Mock) research/i);

    // Free tier cannot approve campaign
    await expect(approveCampaign("proj-b2b", "camp-b2b-1")).rejects.toThrow(
      "Sending outreach emails requires a Pro plan or higher."
    );

    // Upgrade to Pro
    await updateSubscription("pro");

    const approved = await approveCampaign("proj-b2b", "camp-b2b-1");
    expect(approved.campaigns[0].status).toBe("approved");
    expect(approved.timeline[0].label).toMatch(/outreach batch/i);
  });

  it("creates branch records for comparison", async () => {
    const project = await createBranch("proj-b2b");
    expect(project.branches.at(-1)?.status).toBe("testing");
  });

  it("creates a pivot draft without inventing an alternative or raising confidence", async () => {
    const original = (await listProjects()).find((project) => project.id === "proj-b2b")!;
    const project = await createBranch(original.id, pivotDraftPayload({ ...original, decision: "pivot" }));
    const draft = project.branches.at(-1);
    expect(draft).toMatchObject({
      name: "Pivot direction to define",
      status: "paused",
      confidence: 0,
      assumptionsChanged: [],
    });
    expect(draft?.changedTargetCustomer).toBeUndefined();
    expect(draft?.changedValueProposition).toBeUndefined();
    expect(project.confidence).toBe(original.confidence);
    expect(project.decision).toBe(original.decision);
  });

  it("persists deterministic autonomous mock run without verified evidence or decision overwrite", async () => {
    const before = (await listProjects()).find((project) => project.id === "proj-b2b");
    const beforeEvidenceIds = new Set(before?.evidence.map((item) => item.id));

    const project = await startAutonomousValidation("proj-b2b", {
      goal: "find_strongest_positioning",
      maxIterations: 3,
      constraints: "B2B only; Europe first",
    });

    const run = project.autonomousRuns?.[0];
    expect(run?.status).toBe("completed");
    expect(run?.evidenceStatus).toBe("mock_unverified");
    expect(run?.recommendedDecision).toBe("test_demand");
    expect(project.decision).toBe(before?.decision);
    expect(project.confidence).toBe(before?.confidence);
    expect(project.evidence.map((item) => item.id)).toEqual([...beforeEvidenceIds]);
    expect(project.evidence.some((item) => item.status === "verified" && !beforeEvidenceIds.has(item.id))).toBe(false);

    const suggestedBranch = project.branches.find((branch) => branch.id === run?.branchIds[0]);
    expect(suggestedBranch?.status).toBe("testing");
    expect(suggestedBranch?.reason).toMatch(/mock autonomous validation/i);
    expect(project.timeline[0].type).toBe("autonomous_validation");
  });

  it("creates a manual prospect and discovers ICP prospects without fabricating emails", async () => {
    const created = await createProspect("proj-b2b", {
      name: "Sam Rivera",
      company: "Rivera Freight",
      role: "Head of Ops",
    });
    expect(created.prospects[0]).toMatchObject({
      company: "Rivera Freight",
      suggestedBuyer: "Head of Ops",
      recipientEmail: null,
      state: "qualified",
    });
    expect(created.prospects[0].contacts[0]).toMatchObject({ name: "Sam Rivera", role: "Head of Ops" });

    const discovered = await discoverProspects("proj-b2b");
    expect(discovered.prospects.length).toBeGreaterThan(created.prospects.length);
    const firstDiscovered = discovered.prospects[0];
    expect(firstDiscovered.recipientEmail).toBeNull();
    expect(firstDiscovered.state).toBe("discovered");
  });
});

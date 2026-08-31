import { beforeEach, describe, expect, it } from "vitest";
import { approveCampaign, createBranch, createProject, listProjects, resetMockState, runMockResearch, startAutonomousValidation } from "./projectService";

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
    expect(project.stage).toBe("research");
    expect(project.currentHypothesis.statement).toContain("Small dental offices");
  });

  it("fails project creation for the mock failure trigger", async () => {
    await expect(createProject({ idea: "fail this", targetCustomer: "operators" })).rejects.toThrow(/narrower customer segment/i);
  });

  it("updates research and campaign state through async contracts", async () => {
    const researched = await runMockResearch("proj-fresh");
    expect(researched.confidence).toBeGreaterThanOrEqual(46);
    expect(researched.timeline[0].label).toBe("Mock research run");

    const approved = await approveCampaign("proj-b2b", "camp-b2b-1");
    expect(approved.campaigns[0].status).toBe("approved");
    expect(approved.timeline[0].label).toMatch(/outreach batch/i);
  });

  it("creates branch records for comparison", async () => {
    const project = await createBranch("proj-b2b");
    expect(project.branches.at(-1)?.status).toBe("testing");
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
});

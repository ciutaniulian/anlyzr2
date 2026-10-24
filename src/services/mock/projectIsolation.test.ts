import { describe, expect, it } from "vitest";
import { createProject, listProjects, resetMockState } from "./projectService";

describe("P0 Project Data Isolation", () => {
  it("reset restores seeded demo projects instead of merely reloading created ones", async () => {
    resetMockState();
    const seededIds = (await listProjects()).map((project) => project.id);
    const created = await createProject({
      idea: "A new demo concept",
      targetCustomer: "Independent operators",
      categoryHint: "b2b_saas",
    });
    expect((await listProjects()).some((project) => project.id === created.id)).toBe(true);

    resetMockState();
    expect((await listProjects()).map((project) => project.id)).toEqual(seededIds);
  });

  it("pre-seeded projects have 100% data isolation for all child collections", async () => {
    resetMockState();
    const projects = await listProjects();

    for (const project of projects) {
      // Experiments
      for (const exp of project.experiments) {
        expect(exp.projectId, `Experiment ${exp.id} in project ${project.id} has wrong projectId`).toBe(project.id);
      }
      // Landing pages
      for (const lp of project.landingPages) {
        expect(lp.projectId, `Landing page ${lp.id} in project ${project.id} has wrong projectId`).toBe(project.id);
      }
      // Prospects
      for (const prospect of project.prospects) {
        expect(prospect.projectId, `Prospect ${prospect.id} in project ${project.id} has wrong projectId`).toBe(project.id);
      }
      // Campaigns
      for (const campaign of project.campaigns) {
        expect(campaign.projectId, `Campaign ${campaign.id} in project ${project.id} has wrong projectId`).toBe(project.id);
      }
      // Branches
      for (const branch of project.branches) {
        expect(branch.projectId, `Branch ${branch.id} in project ${project.id} has wrong projectId`).toBe(project.id);
      }
      // Claims
      for (const claim of project.claims) {
        expect(claim.projectId, `Claim ${claim.id} in project ${project.id} has wrong projectId`).toBe(project.id);
      }
      // Timeline
      for (const event of project.timeline) {
        expect(event.projectId, `Timeline event ${event.id} in project ${project.id} has wrong projectId`).toBe(project.id);
      }
    }
  });

  it("creating a new project never inherits child entities or risks from other projects", async () => {
    resetMockState();
    const created = await createProject({
      idea: "Automated invoice reconciliation for sub-contractor accounts payable",
      targetCustomer: "Commercial sub-contractor controllers",
      categoryHint: "b2b_saas",
    });

    // Check project identity
    expect(created.name).toContain("Automated invoice reconciliation");
    expect(created.targetCustomer).toBe("Commercial sub-contractor controllers");

    // Must NOT contain roommate finder risks or landing pages
    for (const risk of created.risks) {
      expect(risk.title.toLowerCase()).not.toContain("profile completion");
      expect(risk.title.toLowerCase()).not.toContain("roommate");
    }
    for (const exp of created.experiments) {
      expect(exp.projectId).toBe(created.id);
      expect(exp.hypothesis.toLowerCase()).not.toContain("roommate");
    }
    for (const lp of created.landingPages) {
      expect(lp.projectId).toBe(created.id);
      expect(lp.headline.toLowerCase()).not.toContain("roommate");
    }
    for (const branch of created.branches) {
      expect(branch.projectId).toBe(created.id);
      expect(branch.name.toLowerCase()).not.toContain("student");
    }
  });
});

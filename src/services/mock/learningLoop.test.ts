import { describe, expect, it } from "vitest";
import {
  addEvidence,
  approveCampaign,
  getProject,
  listProjects,
  recordCampaignReplies,
  recordExperimentResult,
  recordLandingPageMetrics,
  resetMockState,
  updateExperimentStatus,
  updateExperiment,
  updateSubscription,
  updateValidationCategory,
} from "./projectService";

describe("Frontend Domain Learning Loop Integration", () => {
  it("safe mock state boundary: returned objects are deep clones", async () => {
    resetMockState();
    const list = await listProjects();
    const proj = list[0];

    // Mutate local object property directly
    proj.name = "Contaminated Name";

    // Refetch project from service
    const fresh = await getProject(proj.id);
    expect(fresh?.name).not.toBe("Contaminated Name");
  });

  it("B2B flow: approve campaign scopes ONLY ready prospect IDs and transitions state", async () => {
    resetMockState();
    const project = await getProject("proj-b2b");
    expect(project).not.toBeNull();

    const campaign = project!.campaigns[0];
    expect(campaign.readyProspectIds).toContain("pros-b2b-1");
    expect(campaign.needsReviewProspectIds).toContain("pros-b2b-2");
    expect(campaign.rejectedProspectIds).toContain("pros-b2b-3");

    // Free tier is blocked
    await expect(approveCampaign("proj-b2b", campaign.id)).rejects.toThrow(
      "Sending outreach emails requires a Pro plan or higher."
    );

    // Upgrade to Pro
    await updateSubscription("pro");

    const updated = await approveCampaign("proj-b2b", campaign.id);
    const p1 = updated.prospects.find((p) => p.id === "pros-b2b-1");
    const p2 = updated.prospects.find((p) => p.id === "pros-b2b-2");
    const p3 = updated.prospects.find((p) => p.id === "pros-b2b-3");

    expect(p1?.state).toBe("contacted");
    expect(p2?.state).toBe("needs_review"); // Unaffected because it wasn't in readyProspectIds!
    expect(p3?.state).toBe("rejected");
  });

  it("B2B flow: record campaign replies creates evidence, reply insights, and recalculates verdict", async () => {
    resetMockState();
    const project = await getProject("proj-b2b");
    const campaignId = project!.campaigns[0].id;
    const updated = await recordCampaignReplies("proj-b2b", campaignId, [
      { label: "interview_accepted", quote: "We experience invoice close delay every month-end." },
      { label: "price_concern", quote: "$500/mo is slightly high for our 30-person firm." },
    ]);

    expect(updated.evidence.length).toBeGreaterThan(2);
    expect(updated.replyInsights.some((r) => r.label === "interview_accepted")).toBe(true);
    expect(updated.timeline[0].label).toContain("Recorded 2 outreach replies");
    expect(updated.confidence).toBeGreaterThan(0);
  });

  it("B2C flow: record landing page metrics calculates conversion rate and generates demand evidence", async () => {
    resetMockState();
    const updated = await recordLandingPageMetrics("proj-fresh", "lp-fresh-main", {
      visitors: 400,
      signups: 32, // 8% conversion rate -> strong demand signal!
    });

    expect(updated.landingPages[0].state).toBe("complete");
    expect(updated.evidence.some((e) => e.summary.includes("8.0% conversion rate"))).toBe(true);
    expect(updated.confidence).toBeGreaterThan(22);
  });

  it("Experiment result loop: recording experiment outcome generates claim/evidence and updates verdict", async () => {
    resetMockState();
    await updateExperiment("proj-fresh", "exp-fresh-landing", { successThreshold: 30, failureThreshold: 5, minimumSampleSize: 100, metricUnit: "count" });
    await updateExperimentStatus("proj-fresh", "exp-fresh-landing", "running");
    const updated = await recordExperimentResult("proj-fresh", "exp-fresh-landing", {
      actualOutcome: "45 waitlist signups from 320 targeted student visits",
      status: "complete",
      interpretation: "High student demand confirmed before housing lottery.",
      dimension: "demand",
      evidenceStrength: "strong",
      observedValue: 45,
      observedSampleSize: 320,
      resultEvidenceKind: "observed_behavior",
      sourceUrl: "https://example.com/waitlist-report",
    });

    const exp = updated.experiments.find((e) => e.id === "exp-fresh-landing");
    expect(exp?.status).toBe("complete");
    expect(exp?.evidenceGenerated.length).toBeGreaterThan(0);
    expect(updated.evidence.some((e) => e.summary.includes("45 waitlist signups"))).toBe(true);
  });

  it("Add evidence flow: adding user evidence links to hypothesis and updates confidence", async () => {
    resetMockState();
    const initial = await getProject("proj-fresh");
    const hypId = initial!.hypotheses[0].id;

    const updated = await addEvidence("proj-fresh", {
      claimText: "8 of 10 interviewed students prefer verified roommate matching",
      dimension: "customer_problem",
      summary: "Interviewed 10 dorm students in campus quad; 8 expressed severe roommate anxiety.",
      sourceTitle: "Student Quad Interview Sprint",
      sourceType: "interview",
      status: "verified",
      strength: "strong",
      hypothesisId: hypId,
      relationship: "supports",
    });

    const hyp = updated.hypotheses.find((h) => h.id === hypId);
    expect(hyp?.status).toBe("untested");
    expect(hyp?.supportingEvidenceIds.length).toBeGreaterThan(0);
    expect(updated.confidence).toBeGreaterThan(initial!.confidence);
  });

  it("Category override: updating validation category updates route and strategy", async () => {
    resetMockState();
    const updated = await updateValidationCategory("proj-fresh", "b2b_saas");
    expect(updated.validationRoute.category).toBe("b2b_saas");
    expect(updated.validationRoute.strategy).toContain("B2B prospect discovery");
  });
});

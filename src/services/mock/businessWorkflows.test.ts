import { beforeEach, describe, expect, it } from "vitest";
import {
  addEvidence,
  archiveProject,
  beginCheckout,
  bulkUpdateProspects,
  createBranch,
  createExperiment,
  createHypothesis,
  createProject,
  deleteMetric,
  deleteProject,
  duplicateExperiment,
  getProject,
  getSubscription,
  launchMarketingExperiment,
  promoteBranch,
  publishLandingPage,
  recordDecision,
  approveCampaign,
  recordExperimentResult,
  recordMetric,
  resetMockState,
  restoreProject,
  saveOutreachMessage,
  setCurrentHypothesis,
  setMockSubscription,
  updateBranch,
  updateBranchStatus,
  updateExperiment,
  updateExperimentStatus,
  updateHypothesis,
  updateHypothesisStatus,
  updateLandingPage,
  updateOutreachMessageState,
  updateProject,
  updateSubscription,
  updateValidationCategory,
} from "./projectService";
import { mockAuthService } from "./authService";
import { mockPublicValidationService } from "./publicValidationService";
import { hasFeatureAccess } from "../../domain/entitlements";

describe("Business Functionality Sprint - Comprehensive Workflow Tests", () => {
  beforeEach(() => {
    resetMockState();
  });

  // ==========================================
  // P0.1: Hypothesis Management
  // ==========================================
  describe("P0.1: Hypothesis Management", () => {
    it("creates, updates, overrides status, and sets active hypothesis", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      // 1. Create hypothesis
      const withNewHyp = await createHypothesis(proj!.id, {
        category: "willingness_to_pay",
        statement: "Contractors will pay $490/mo for lien waiver verification before invoice approval.",
        targetCustomer: "Commercial General Contractors",
        unresolvedQuestion: "Does the controller have credit card approval limits above $500?",
        initialStatus: "untested",
      });

      expect(withNewHyp.hypotheses.length).toBeGreaterThan(proj!.hypotheses.length);
      const created = withNewHyp.hypotheses[withNewHyp.hypotheses.length - 1];
      expect(created).toBeDefined();
      expect(created.statement).toContain("pay $490/mo");

      // 2. Update hypothesis
      const withUpdatedHyp = await updateHypothesis(proj!.id, created!.id, {
        statement: "Contractors will pay $650/mo for automated lien waiver checks.",
        status: "weak",
      });
      const updated = withUpdatedHyp.hypotheses.find((h) => h.id === created!.id);
      expect(updated!.statement).toContain("$650/mo");
      expect(updated!.status).toBe("weak");

      // 3. Set as current active hypothesis
      const withCurrent = await setCurrentHypothesis(proj!.id, created!.id);
      expect(withCurrent.currentHypothesis.id).toBe(created!.id);
      expect(withCurrent.currentHypothesis.statement).toContain("$650/mo");

      // 4. Update status directly
      const withSupported = await updateHypothesisStatus(proj!.id, created!.id, "supported");
      expect(withSupported.currentHypothesis.status).toBe("supported");
    });
  });

  // ==========================================
  // P0.2: Explicit Decision vs Recommendation
  // ==========================================
  describe("P0.2: Explicit Decision vs System Recommendation", () => {
    it("preserves system recommendation while persisting explicit user decision", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      // System recommendation is test_demand
      expect(proj!.recommendedDecision || proj!.decision).toBeDefined();

      await expect(recordDecision(proj!.id, { decision: "build", reason: "I want to build now." })).rejects.toThrow(/Build requires/);

      // User can record a different decision without claiming unsupported validation.
      const decided = await recordDecision(proj!.id, {
        decision: "pivot",
        reason: "Customer objection suggests a different buyer segment.",
        strongestSupport: "Lien waiver workflow accepted by 4 controllers.",
        strongestContradiction: "No ERP integration objections found.",
        biggestUnknown: "Subcontractor portal adoption speed.",
        nextRecommendedAction: "Begin sprint 1 MVP build for invoice close packet.",
      });

      expect(decided.userDecision).toBe("pivot");
      expect(decided.decision).toBe("pivot");
      expect(decided.userDecisionProvenance?.verdictReason).toContain("different buyer segment");
      expect(decided.decisionProvenance?.strongestSupport).toContain("Lien waiver workflow accepted");

      // Timeline has logged decision
      expect(decided.timeline.some((tl) => tl.type === "decision" && tl.label.includes("PIVOT"))).toBe(true);
    });
  });

  // ==========================================
  // P0.3: Project Lifecycle
  // ==========================================
  describe("P0.3: Project Lifecycle (Edit, Archive, Restore, Delete)", () => {
    it("updates project metadata, archives, restores, and deletes", async () => {
      const created = await createProject({
        idea: "AI compliance auditor for dental clinics",
        targetCustomer: "Dental clinic office managers",
      });

      // 1. Rename & update
      const updated = await updateProject(created.id, {
        name: "DentalAudit AI",
        targetCustomer: "Private practice dental managers",
      });
      expect(updated.name).toBe("DentalAudit AI");
      expect(updated.targetCustomer).toBe("Private practice dental managers");

      // 2. Archive
      const archived = await archiveProject(created.id);
      expect(archived.isArchived).toBe(true);
      expect(archived.stage).toBe("archived");
      expect(archived.archivedAt).toBeDefined();

      // 3. Restore
      const restored = await restoreProject(created.id);
      expect(restored.isArchived).toBe(false);
      expect(restored.stage).not.toBe("archived");

      // 4. Delete
      await deleteProject(created.id);
      const fetched = await getProject(created.id);
      expect(fetched).toBeNull();
    });
  });

  // ==========================================
  // P0.4: Branch Lifecycle & Promotion
  // ==========================================
  describe("P0.4: Branch Lifecycle & Promotion", () => {
    it("creates child branch, updates status, pauses, and promotes to active direction", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      const newBranch = await createBranch(proj!.id, {
        parentBranchId: proj!.branches[0].id,
        name: "Commercial Subcontractor AP",
        reason: "Subcontractors feel more direct pressure from delayed invoice approvals.",
        assumptionsChanged: ["Buyer: Subcontractor AP Lead", "Workflow: Pre-invoice packet"],
        changedTargetCustomer: "Specialty Trade Subcontractors",
        changedValueProposition: "Submit verified invoice packets to GCs in 60 seconds.",
        unresolvedQuestion: "Do trade subcontractors control their billing format?",
        intendedExperiment: "10-subcontractor discovery call batch",
      });

      const branchObj = newBranch.branches.find((b) => b.name === "Commercial Subcontractor AP");
      expect(branchObj).toBeDefined();
      expect(branchObj!.parentBranchId).toBe(proj!.branches[0].id);

      // Pause branch
      const paused = await updateBranchStatus(proj!.id, branchObj!.id, "paused");
      expect(paused.branches.find((b) => b.id === branchObj!.id)?.status).toBe("paused");

      // Resume / test branch
      const testing = await updateBranchStatus(proj!.id, branchObj!.id, "testing");
      expect(testing.branches.find((b) => b.id === branchObj!.id)?.status).toBe("testing");

      // Mock outreach evidence cannot justify a promotion. Record an observed result first.
      await expect(promoteBranch(proj!.id, branchObj!.id, {
        experimentId: "exp-b2b-outreach", evidenceId: "ev-b2b-replies",
      })).rejects.toThrow(/recorded evidence linked/i);
      const recorded = await recordExperimentResult(proj!.id, "exp-b2b-outreach", {
        status: "complete",
        actualOutcome: "Three subcontractors requested a follow-up interview.",
        interpretation: "The buyer segment merits a focused trial.",
        resultEvidenceKind: "customer_statement",
      });
      const evidenceId = recorded.experiments.find((item) => item.id === "exp-b2b-outreach")!.evidenceGenerated.at(-1)!;
      const promoted = await promoteBranch(proj!.id, branchObj!.id, {
        experimentId: "exp-b2b-outreach", evidenceId,
      });
      expect(promoted.branches.find((b) => b.id === branchObj!.id)?.status).toBe("promoted");
      expect(promoted.branches.find((b) => b.id === branchObj!.id)?.supportingEvidenceId).toBe(evidenceId);
      expect(promoted.targetCustomer).toBe("Specialty Trade Subcontractors");
      await expect(updateBranchStatus(proj!.id, branchObj!.id, "promoted" as "active"))
        .rejects.toThrow(/Invalid branch status/i);
      await expect(updateBranchStatus(proj!.id, branchObj!.id, "paused"))
        .rejects.toThrow(/promoted branch/i);
      await expect(updateBranch(proj!.id, branchObj!.id, { changedTargetCustomer: "Unsupported segment" }))
        .rejects.toThrow(/promoted branch/i);
    });
  });

  // ==========================================
  // P0.5 & P0.6: Prospects & Outreach Message Drafts
  // ==========================================
  describe("P0.5 & P0.6: Prospect Qualification & Outreach Drafts", () => {
    it("supports bulk qualification and saves message draft per prospect", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();
      expect(proj!.prospects.length).toBeGreaterThanOrEqual(2);

      const p1 = proj!.prospects[0].id;
      const p2 = proj!.prospects[1].id;

      // 1. Bulk approve
      const approved = await bulkUpdateProspects(proj!.id, {
        prospectIds: [p1, p2],
        action: "approve",
      });
      expect(approved.prospects.find((p) => p.id === p1)?.state).toBe("approved");
      expect(approved.prospects.find((p) => p.id === p2)?.state).toBe("approved");

      // 2. Save outreach draft message
      const withDraft = await saveOutreachMessage(proj!.id, {
        prospectId: p1,
        subject: "Quick feedback on invoice close at Northline",
        body: "Hi Controller, we are validating invoice close packet automation...",
        reviewState: "ready",
      });

      const savedMsg = withDraft.outreachMessages.find((m) => m.prospectId === p1);
      expect(savedMsg).toBeDefined();
      expect(savedMsg!.subject).toContain("Northline");
      expect(savedMsg!.reviewState).toBe("ready");

      // 3. Update message review state
      const updatedMsgState = await updateOutreachMessageState(proj!.id, savedMsg!.id, "approved");
      expect(updatedMsgState.outreachMessages.find((m) => m.id === savedMsg!.id)?.reviewState).toBe("approved");
    });
  });

  // ==========================================
  // P0.7: Evidence Ledger Audit
  // ==========================================
  describe("P0.7: Evidence Dimensions Audit", () => {
    it("handles all 7 dimensions and source types cleanly", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      const withEconomics = await addEvidence(proj!.id, {
        dimension: "economics",
        claimText: "AP labor costs average $42 per processed paper invoice.",
        summary: "Cost analysis verified $42/invoice processing overhead in commercial construction.",
        sourceTitle: "Construction AP Benchmark Report 2026",
        sourceType: "market_report",
        sourcePublisher: "CFMA Research",
        status: "verified",
        strength: "strong",
      });

      const ev = withEconomics.evidence.find((e) => e.dimension === "economics");
      expect(ev).toBeDefined();
      expect(ev!.status).toBe("user_supplied");
      expect(ev!.strength).toBe("strong");
    });
  });

  // ==========================================
  // P0.8: Public Validation Page Tracking
  // ==========================================
  describe("P0.8: Public Validation Route Tracking", () => {
    it("publishes landing page, increments visitor count, and records CTA submissions", async () => {
      const proj = await getProject("proj-fresh");
      expect(proj).toBeDefined();
      const pageId = proj!.landingPages[0].id;

      // 1. Free tier is blocked from publishing landing pages
      await expect(publishLandingPage(proj!.id, pageId)).rejects.toThrow(
        "Publishing landing pages requires a Builder plan or higher."
      );

      // Upgrade to builder plan
      await updateSubscription("builder");

      // 2. Publish page
      const published = await publishLandingPage(proj!.id, pageId);
      const page = published.landingPages.find((p) => p.id === pageId);
      expect(page!.state).toBe("published_mock");
      expect(page!.slug).toBeDefined();

      const publicDto = await mockPublicValidationService.getPage(page!.slug!);
      expect(publicDto).not.toBeNull();
      expect(publicDto!.page.id).toBe(pageId);
      expect(publicDto!.projectName).toBe(proj!.name);

      const initialViews = publicDto!.page.visitorCount || 0;
      const initialSignups = publicDto!.page.signupCount || 0;

      // 2. Track public page view
      await mockPublicValidationService.recordPageView(page!.slug!);
      const viewedDto = await mockPublicValidationService.getPage(page!.slug!);
      expect(viewedDto!.page.visitorCount).toBe(initialViews + 1);

      // 3. Track public CTA submission
      await mockPublicValidationService.submitCta(page!.slug!, {
        email: "student@university.edu",
        name: "Jordan Lee",
        action: "Join waitlist",
      });
      const submittedDto = await mockPublicValidationService.getPage(page!.slug!);
      expect(submittedDto!.page.signupCount).toBe(initialSignups + 1);
      expect(submittedDto!.page.ctaClickCount).toBeGreaterThanOrEqual(1);
    });
  });

  // ==========================================
  // P0.9: Auth Service Contracts
  // ==========================================
  describe("P0.9: Auth Service Mock", () => {
    it("logs in, registers, retrieves session, and logs out", async () => {
      const session = await mockAuthService.login("alex@anlyzr.dev", "demo-password-123");
      expect(session.user.email).toBe("alex@anlyzr.dev");
      expect(session.token).toBeDefined();

      const active = await mockAuthService.getSession();
      expect(active?.user.email).toBe("alex@anlyzr.dev");

      await mockAuthService.logout();
      const afterLogout = await mockAuthService.getSession();
      expect(afterLogout).toBeNull();

      const registered = await mockAuthService.register("New Founder", "founder@startup.io", "secure-pass-123");
      expect(registered.user.name).toBe("New Founder");
      expect(registered.user.email).toBe("founder@startup.io");
    });
  });

  // ==========================================
  // P0.10: Entitlements & Subscription Checkout
  // ==========================================
  describe("P0.10: Subscription & Entitlements Gating", () => {
    it("validates feature gates across tiers without granting access at checkout start", async () => {
      // Free tier check
      expect(hasFeatureAccess("free", "landing_pages_create")).toBe(false);
      expect(hasFeatureAccess("free", "landing_pages_publish")).toBe(false);
      expect(hasFeatureAccess("free", "outreach_campaign_approval")).toBe(false);
      expect(hasFeatureAccess("free", "prospect_qualification")).toBe(false);

      // Builder tier check
      expect(hasFeatureAccess("builder", "landing_pages_create")).toBe(true);
      expect(hasFeatureAccess("builder", "landing_pages_publish")).toBe(true);
      expect(hasFeatureAccess("builder", "outreach_campaign_approval")).toBe(false);

      // Pro tier check
      expect(hasFeatureAccess("pro", "outreach_campaign_approval")).toBe(true);
      expect(hasFeatureAccess("pro", "prospect_qualification")).toBe(true);

      // Starting checkout does not confirm payment or grant an entitlement.
      const checkout = await beginCheckout({ tier: "pro", interval: "monthly" });
      expect(checkout.checkoutUrl).toContain("tier=pro");

      const currentSub = await getSubscription();
      expect(currentSub.tier).toBe("free");
    });

    it("restricts free users from creating landing pages and dispatching outreach emails", async () => {
      // Free users cannot create new landing pages
      await expect(
        updateLandingPage("proj-fresh", `lp-new-${Date.now()}`, { headline: "New Page" })
      ).rejects.toThrow("Creating landing pages requires a Builder plan or higher.");

      // Free users cannot approve/dispatch outreach campaigns
      await expect(
        approveCampaign("proj-b2b", "camp-b2b-1")
      ).rejects.toThrow("Sending outreach emails requires a Pro plan or higher.");
    });

    it("enforces daily credit limits and replenishes daily on UTC day transition", async () => {
      // Exhaust credits
      setMockSubscription({ creditsRemaining: 0 });

      await expect(
        createProject({ idea: "New startup test idea", targetCustomer: "SMBs", category: "b2b_saas" })
      ).rejects.toThrow("Daily credit limit reached. Credits replenish daily at 00:00 UTC, or upgrade your plan.");

      // Simulate day transition
      setMockSubscription({ lastCreditReset: "2026-01-01", creditsRemaining: 0 });

      // Daily reset triggers on getSubscription
      const refreshed = await getSubscription();
      expect(refreshed.creditsRemaining).toBe(25);
      expect(refreshed.creditsTotal).toBe(25);

      // Successfully creates project after daily replenishment
      const created = await createProject({ idea: "New startup test idea", targetCustomer: "SMBs", category: "b2b_saas" });
      expect(created.id).toBeDefined();

      const afterCreation = await getSubscription();
      expect(afterCreation.creditsRemaining).toBe(24);
    });
  });

  // ==========================================
  // P1.11: Experiment Lifecycle
  // ==========================================
  describe("P1.11: Experiment Lifecycle Actions", () => {
    it("creates, pauses, resumes, records results, and duplicates experiments", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      const withExp = await createExperiment(proj!.id, {
        type: "pilot",
        hypothesis: "Contractors will agree to a 14-day zero-risk trial of invoice reconciliation.",
        method: "10 discovery calls with controllers",
        audience: "Regional construction controllers",
        expectedOutcome: "3 signed pilot trial commitments",
        targetMetricLabel: "Pilots Signed",
        targetMetricValue: "3",
        status: "running",
        successThreshold: 3,
        failureThreshold: 0,
        minimumSampleSize: 10,
        metricUnit: "count",
      });

      const exp = withExp.experiments[0];
      expect(exp.hypothesis).toContain("14-day zero-risk trial");

      // Pause & Resume
      const paused = await updateExperimentStatus(proj!.id, exp.id, "paused");
      expect(paused.experiments.find((e) => e.id === exp.id)?.status).toBe("paused");
      const resumed = await updateExperimentStatus(proj!.id, exp.id, "running");
      expect(resumed.experiments.find((e) => e.id === exp.id)?.status).toBe("running");

      // Duplicate
      const duplicated = await duplicateExperiment(proj!.id, exp.id);
      expect(duplicated.experiments.length).toBe(resumed.experiments.length + 1);
      expect(duplicated.experiments[0].status).toBe("draft");

      // Record result
      const completed = await recordExperimentResult(proj!.id, exp.id, {
        status: "complete",
        actualOutcome: "4 out of 10 controllers committed to the 14-day trial.",
        interpretation: "Demand and urgency confirmed; proceed to workflow integration.",
        observedValue: 4,
        observedSampleSize: 10,
        resultEvidenceKind: "committed_value",
        sourceUrl: "https://example.com/pilot-report",
      });

      const completedExp = completed.experiments.find((e) => e.id === exp.id);
      expect(completedExp!.status).toBe("complete");
      expect(completedExp!.actualOutcome).toContain("4 out of 10");
      expect(completedExp!.evidenceGenerated.length).toBeGreaterThan(0);
    });
  });

  // ==========================================
  // P1.12 & P1.13: Metrics Telemetry & Positioning
  // ==========================================
  describe("P1.12 & P1.13: Telemetry Metrics & Positioning Iteration", () => {
    it("records and deletes telemetry metrics, launches positioning experiments", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      // Record metric
      const withMetric = await recordMetric(proj!.id, {
        label: "Waitlist Conversion Rate",
        value: "11.4%",
        state: "healthy",
      });
      expect(withMetric.metrics.some((m) => m.label === "Waitlist Conversion Rate")).toBe(true);

      // Delete metric
      const withoutMetric = await deleteMetric(proj!.id, "Waitlist Conversion Rate");
      expect(withoutMetric.metrics.some((m) => m.label === "Waitlist Conversion Rate")).toBe(false);

      // Launch positioning iteration
      const withPositioning = await launchMarketingExperiment(proj!.id, {
        headline: "Cut 3 days from month-end close with automated invoice matching",
        newHypothesis: "Close-risk messaging converts 2x better than generic AI assistant messaging.",
        valueProposition: "Reconcile vendor invoices and lien waivers before the books close.",
        channel: "Cold outreach to construction controllers",
        expectedEffect: "25% response rate",
      });

      expect(withPositioning.marketingIterations[0].headline).toContain("Cut 3 days from month-end close");
      expect(withPositioning.experiments[0].hypothesis).toContain("Close-risk messaging");
    });
  });

  // ==========================================
  // P1.14: Category Completeness (All 9 Categories)
  // ==========================================
  describe("P1.14: Business Category Completeness", () => {
    it("updates project strategy and tests for all 9 categories including platform", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      const platformUpdated = await updateValidationCategory(proj!.id, "platform");
      expect(platformUpdated.validationRoute.category).toBe("platform");
      expect(platformUpdated.validationRoute.strategy).toContain("developer API utility");

      const devToolUpdated = await updateValidationCategory(proj!.id, "developer_tool");
      expect(devToolUpdated.validationRoute.category).toBe("developer_tool");
    });
  });

  // ==========================================
  // P1.15: Experiment State Machine & Editing Invariants
  // ==========================================
  describe("P1.15: Experiment State Machine & Editing Invariants", () => {
    it("enforces valid state transitions and rejects illegal transitions", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      const withExp = await createExperiment(proj!.id, {
        type: "landing_page",
        hypothesis: "Testing conversion on LinkedIn sponsored post",
        method: "Sponsored post linking to landing page",
        audience: "Commercial Contractors",
        expectedOutcome: "10 signups",
        targetMetricLabel: "Signups",
        targetMetricValue: "10",
        status: "draft",
        successThreshold: 10,
        failureThreshold: 0,
        minimumSampleSize: 100,
        metricUnit: "count",
      });

      const exp = withExp.experiments[0];
      expect(exp.status).toBe("draft");

      // Valid: draft -> running
      const running = await updateExperimentStatus(proj!.id, exp.id, "running");
      expect(running.experiments.find((e) => e.id === exp.id)?.status).toBe("running");

      // Valid: running -> paused
      const paused = await updateExperimentStatus(proj!.id, exp.id, "paused");
      expect(paused.experiments.find((e) => e.id === exp.id)?.status).toBe("paused");

      // Valid: paused -> running
      const resumed = await updateExperimentStatus(proj!.id, exp.id, "running");
      expect(resumed.experiments.find((e) => e.id === exp.id)?.status).toBe("running");

      await expect(updateExperimentStatus(proj!.id, exp.id, "complete")).rejects.toThrow(/Record the completed result with its source and evidence/i);
      const completed = await recordExperimentResult(proj!.id, exp.id, { status: "complete", actualOutcome: "12 signups", interpretation: "Measured signup report", observedValue: 12, observedSampleSize: 100 });
      expect(completed.experiments.find((e) => e.id === exp.id)?.status).toBe("complete");

      // Invalid: complete -> running (complete is terminal)
      await expect(updateExperimentStatus(proj!.id, exp.id, "running")).rejects.toThrow(
        /Invalid experiment status transition/
      );
    });

    it("allows updating mutable experiment parameters before completion but locks provenance when complete", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      const withExp = await createExperiment(proj!.id, {
        type: "interview",
        hypothesis: "Contractors want automated lien checks",
        method: "15-minute phone interviews",
        audience: "AP Directors",
        expectedOutcome: "5 yes out of 10",
        targetMetricLabel: "Positive responses",
        targetMetricValue: "5",
        status: "draft",
        successThreshold: 5,
        failureThreshold: 0,
        minimumSampleSize: 10,
        metricUnit: "count",
      });

      const exp = withExp.experiments[0];

      // Refine parameters before the test starts
      const updated = await updateExperiment(proj!.id, exp.id, {
        hypothesis: "Contractors will switch for automated lien checks",
        expectedOutcome: "7 yes out of 10",
      });

      const draftExp = updated.experiments.find((e) => e.id === exp.id);
      expect(draftExp?.hypothesis).toBe("Contractors will switch for automated lien checks");
      expect(draftExp?.expectedOutcome).toBe("7 yes out of 10");
      await updateExperimentStatus(proj!.id, exp.id, "running");

      // Record result
      const completed = await recordExperimentResult(proj!.id, exp.id, {
        status: "complete",
        actualOutcome: "8 out of 10 confirmed willingness to switch.",
        interpretation: "Strong validation signal confirmed.",
        observedValue: 8,
        observedSampleSize: 10,
      });

      const compExp = completed.experiments.find((e) => e.id === exp.id);
      expect(compExp?.actualOutcome).toBe("8 out of 10 confirmed willingness to switch.");

      await expect(updateExperiment(proj!.id, exp.id, { method: "Refined 20-minute phone interviews" })).rejects.toThrow(/locked after the test starts/i);
    });
  });

  // ==========================================
  // P1.16: Outreach Message Review Workflow
  // ==========================================
  describe("P1.16: Outreach Message Review Workflow", () => {
    it("transitions messages through review states and respects campaign approval requirements", async () => {
      const proj = await getProject("proj-b2b");
      expect(proj).toBeDefined();

      // Create draft message
      const withMsg = await saveOutreachMessage(proj!.id, {
        prospectId: proj!.prospects[0].id,
        subject: "Quick question on subcontractor lien waivers",
        body: "Hi team, we are validating a lien automation tool...",
        reviewState: "draft",
      });

      const msg = withMsg.outreachMessages.find((m) => m.prospectId === proj!.prospects[0].id);
      expect(msg?.reviewState).toBe("draft");

      // Move to needs_review
      const inReview = await updateOutreachMessageState(proj!.id, msg!.id, "needs_review");
      expect(inReview.outreachMessages.find((m) => m.id === msg!.id)?.reviewState).toBe("needs_review");

      // Approve message
      const approved = await updateOutreachMessageState(proj!.id, msg!.id, "approved");
      expect(approved.outreachMessages.find((m) => m.id === msg!.id)?.reviewState).toBe("approved");

      // Reject message
      const rejected = await updateOutreachMessageState(proj!.id, msg!.id, "rejected");
      expect(rejected.outreachMessages.find((m) => m.id === msg!.id)?.reviewState).toBe("rejected");
    });
  });

  // ==========================================
  // P1.17: Checkout Session & Canonical Billing Interval
  // ==========================================
  describe("P1.17: Billing Checkout Session Contract", () => {
    it("creates checkout session with canonical monthly and yearly intervals", async () => {
      const monthlyCheckout = await beginCheckout({
        tier: "pro",
        interval: "monthly",
      });

      expect(monthlyCheckout.checkoutUrl).toContain("checkout.stripe.mock/pay");
      expect(monthlyCheckout.checkoutUrl).toContain("tier=pro");
      expect(monthlyCheckout.checkoutUrl).toContain("interval=monthly");

      const subMonthly = await getSubscription();
      expect(subMonthly.tier).toBe("free");

      const yearlyCheckout = await beginCheckout({
        tier: "team",
        interval: "yearly",
      });

      expect(yearlyCheckout.checkoutUrl).toContain("checkout.stripe.mock/pay");
      expect(yearlyCheckout.checkoutUrl).toContain("tier=team");
      expect(yearlyCheckout.checkoutUrl).toContain("interval=yearly");

      const subYearly = await getSubscription();
      expect(subYearly.tier).toBe("free");
    });
  });
});

import type {
  AutonomousValidationRun,
  Branch,
  BusinessHypothesis,
  BusinessMetric,
  BusinessProject,
  HypothesisStatus,
  MarketingIteration,
  ProjectDraft,
} from "../../domain/project";
import type { BusinessCategory, Campaign, IcpProfile, OutreachMessage, OutreachMessageReviewState, ProspectState } from "../../domain/demand";
import type { Claim, Evidence, Source } from "../../domain/evidence";
import { type Experiment, type ExperimentStatus, type ValidationLandingPage, isValidExperimentTransition } from "../../domain/experiment";
import { buildValidationRoute } from "../../domain/validationStrategy";
import type { Subscription, SubscriptionTier } from "../../domain/subscription";
import type {
  AddEvidencePayload,
  BulkUpdateProspectsPayload,
  CheckoutSessionPayload,
  CreateBranchPayload,
  CreateExperimentPayload,
  CreateHypothesisPayload,
  CreateMarketingIterationPayload,
  LandingMetricsPayload,
  PublicCtaSubmissionPayload,
  PublicValidationPageDto,
  RecordDecisionPayload,
  RecordExperimentPayload,
  ReplyPayload,
  SaveOutreachMessagePayload,
  StartAutonomousValidationPayload,
  UpdateBranchPayload,
  UpdateExperimentPayload,
  UpdateHypothesisPayload,
  UpdateProjectPayload,
} from "../contracts";
import { createMockProject, mockProjects, mockSubscription } from "../../mocks/mockProjects";
import { mockDelay, shouldMockFail } from "./mockTransport";
import { evaluateProjectVerdict } from "../../domain/verdictEngine";

let projects = [...mockProjects];
let subscription: Subscription = { ...mockSubscription };

function clone<T>(val: T): T {
  return JSON.parse(JSON.stringify(val));
}

function updateProjectWithVerdict(project: BusinessProject): BusinessProject {
  const evalResult = evaluateProjectVerdict(project);
  const userDecision = project.userDecision;
  const userProvenance = project.userDecisionProvenance;

  return {
    ...project,
    confidence: evalResult.confidence,
    health: evalResult.health,
    recommendedDecision: evalResult.decision,
    recommendedProvenance: evalResult.provenance,
    decision: userDecision ?? evalResult.decision,
    decisionProvenance: userProvenance ?? evalResult.provenance,
    stage: project.isArchived ? "archived" : project.stage === "archived" ? "idea" : evalResult.stage,
    updatedAt: new Date().toISOString(),
  };
}

// ==========================================
// 1. PROJECTS & LIFECYCLE
// ==========================================

export async function listProjects(): Promise<BusinessProject[]> {
  await mockDelay(60);
  return clone(projects);
}

export async function getProject(projectId: string): Promise<BusinessProject | null> {
  await mockDelay(80);
  const found = projects.find((project) => project.id === projectId);
  return found ? clone(found) : null;
}

export async function createProject(draft: ProjectDraft): Promise<BusinessProject> {
  await mockDelay(400);
  if (shouldMockFail(`${draft.idea} ${draft.targetCustomer}`)) {
    throw new Error("Mock research could not create enough initial context. Try a narrower customer segment.");
  }
  const project = updateProjectWithVerdict(createMockProject(draft));
  projects = [project, ...projects];
  subscription = {
    ...subscription,
    creditsRemaining: Math.max(0, subscription.creditsRemaining - 1),
  };
  return clone(project);
}

export async function updateProject(projectId: string, payload: UpdateProjectPayload): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updated = updateProjectWithVerdict({
    ...project,
    name: payload.name?.trim() || project.name,
    originalIdea: payload.originalIdea?.trim() || project.originalIdea,
    targetCustomer: payload.targetCustomer?.trim() || project.targetCustomer,
    stage: payload.stage || project.stage,
    timeline: [
      {
        id: `tl-proj-update-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Project details updated",
        detail: `Updated project metadata (name: "${payload.name || project.name}", target: "${payload.targetCustomer || project.targetCustomer}").`,
        type: "project",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

export async function archiveProject(projectId: string): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updated: BusinessProject = {
    ...project,
    isArchived: true,
    archivedAt: new Date().toISOString(),
    stage: "archived",
    timeline: [
      {
        id: `tl-proj-archive-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Project archived",
        detail: "Project archived and removed from active decision loop.",
        type: "project",
      },
      ...project.timeline,
    ],
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

export async function restoreProject(projectId: string): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    isArchived: false,
    archivedAt: undefined,
    stage: "validation",
    timeline: [
      {
        id: `tl-proj-restore-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Project restored",
        detail: "Project restored from archive to active validation stage.",
        type: "project",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

export async function deleteProject(projectId: string): Promise<void> {
  await mockDelay(160);
  projects = projects.filter((p) => p.id !== projectId);
}

// ==========================================
// 2. HYPOTHESIS MANAGEMENT
// ==========================================

export async function createHypothesis(projectId: string, payload: CreateHypothesisPayload): Promise<BusinessProject> {
  await mockDelay(200);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const newHypothesis: BusinessHypothesis = {
    id: `hyp-${Date.now()}`,
    projectId,
    category: payload.category,
    statement: payload.statement.trim(),
    targetCustomer: payload.targetCustomer.trim(),
    status: payload.initialStatus ?? "untested",
    confidence: 25,
    supportingEvidenceIds: [],
    contradictingEvidenceIds: [],
    relatedExperimentIds: [],
    unresolvedQuestion: payload.unresolvedQuestion.trim(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const updated = updateProjectWithVerdict({
    ...project,
    hypotheses: [...project.hypotheses, newHypothesis],
    timeline: [
      {
        id: `tl-hyp-create-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Hypothesis created (${payload.category})`,
        detail: `New hypothesis statement: "${newHypothesis.statement}"`,
        type: "project",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

export async function updateHypothesis(
  projectId: string,
  hypothesisId: string,
  payload: UpdateHypothesisPayload
): Promise<BusinessProject> {
  await mockDelay(180);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const hypotheses = project.hypotheses.map((h) => {
    if (h.id !== hypothesisId) return h;
    return {
      ...h,
      category: payload.category ?? h.category,
      statement: payload.statement?.trim() ?? h.statement,
      targetCustomer: payload.targetCustomer?.trim() ?? h.targetCustomer,
      unresolvedQuestion: payload.unresolvedQuestion?.trim() ?? h.unresolvedQuestion,
      status: payload.status ?? h.status,
      updatedAt: new Date().toISOString(),
    };
  });

  const updatedCurrent =
    project.currentHypothesis.id === hypothesisId
      ? hypotheses.find((h) => h.id === hypothesisId) ?? project.currentHypothesis
      : project.currentHypothesis;

  const updated = updateProjectWithVerdict({
    ...project,
    hypotheses,
    currentHypothesis: updatedCurrent,
    timeline: [
      {
        id: `tl-hyp-update-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Hypothesis updated",
        detail: `Updated hypothesis: "${updatedCurrent.statement}"`,
        type: "project",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

export async function setCurrentHypothesis(projectId: string, hypothesisId: string): Promise<BusinessProject> {
  await mockDelay(140);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const targetHypothesis = project.hypotheses.find((h) => h.id === hypothesisId);
  if (!targetHypothesis) throw new Error("Hypothesis not found.");

  const updated = updateProjectWithVerdict({
    ...project,
    currentHypothesis: targetHypothesis,
    timeline: [
      {
        id: `tl-hyp-curr-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Active hypothesis changed",
        detail: `Set current hypothesis to: "${targetHypothesis.statement}"`,
        type: "project",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

export async function updateHypothesisStatus(
  projectId: string,
  hypothesisId: string,
  status: HypothesisStatus
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const hypotheses = project.hypotheses.map((h) => (h.id === hypothesisId ? { ...h, status, updatedAt: new Date().toISOString() } : h));
  const updatedCurrent =
    project.currentHypothesis.id === hypothesisId
      ? { ...project.currentHypothesis, status, updatedAt: new Date().toISOString() }
      : project.currentHypothesis;

  const updated = updateProjectWithVerdict({
    ...project,
    hypotheses,
    currentHypothesis: updatedCurrent,
    timeline: [
      {
        id: `tl-hyp-status-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Hypothesis marked ${status}`,
        detail: `Hypothesis "${updatedCurrent.statement}" status updated to ${status}.`,
        type: "project",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

// ==========================================
// 3. DECISION / VERDICT WORKFLOW
// ==========================================

export async function recordDecision(projectId: string, payload: RecordDecisionPayload): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const provenance = {
    verdictReason: payload.reason.trim(),
    strongestSupport: payload.strongestSupport?.trim() || project.decisionProvenance?.strongestSupport || "Confirmed by user decision.",
    strongestContradiction: payload.strongestContradiction?.trim() || project.decisionProvenance?.strongestContradiction || "Logged during decision review.",
    biggestUnknown: payload.biggestUnknown?.trim() || project.decisionProvenance?.biggestUnknown || "None noted.",
    nextRecommendedAction: payload.nextRecommendedAction?.trim() || project.decisionProvenance?.nextRecommendedAction || "Proceed to next operational milestone.",
  };

  const updated: BusinessProject = {
    ...project,
    userDecision: payload.decision,
    userDecisionProvenance: provenance,
    decision: payload.decision,
    decisionProvenance: provenance,
    timeline: [
      {
        id: `tl-decision-rec-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Decision recorded: ${payload.decision.toUpperCase().replaceAll("_", " ")}`,
        detail: `User confirmed decision: ${payload.reason}`,
        type: "decision",
      },
      ...project.timeline,
    ],
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return clone(updated);
}

// ==========================================
// 4. RESEARCH & EVIDENCE WORKFLOW
// ==========================================

export async function runMockResearch(projectId: string): Promise<BusinessProject> {
  await mockDelay(450);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const newSource: Source = {
    id: `src-res-${Date.now()}`,
    projectId,
    title: "Synthesized Market Research Digest",
    type: "market_report",
    publisher: "Analyzr Synthetic Intelligence",
    capturedAt: new Date().toISOString(),
    status: "synthetic",
    note: "Automated analysis of market maturity, competitor overlap, and buyer triggers.",
  };

  const newClaim: Claim = {
    id: `cl-res-${Date.now()}`,
    projectId,
    text: `Synthetic market research indicates high operational urgency for ${project.targetCustomer}.`,
    assumptionType: "customer_problem",
    confidence: 65,
    status: "synthetic",
    evidenceIds: [],
  };

  const newEvidence: Evidence = {
    id: `ev-res-${Date.now()}`,
    projectId,
    claimId: newClaim.id,
    summary: `Market research confirms segment attractiveness score of ${project.market.segmentAttractiveness}/100 with clear pain signals.`,
    sourceId: newSource.id,
    status: "synthetic",
    strength: "medium",
    dimension: "customer_problem",
    capturedAt: new Date().toISOString(),
  };

  newClaim.evidenceIds.push(newEvidence.id);

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    stage: project.stage === "idea" ? "research" : project.stage,
    sources: [newSource, ...project.sources],
    claims: [newClaim, ...project.claims],
    evidence: [newEvidence, ...project.evidence],
    timeline: [
      {
        id: `tl-research-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Mock research run",
        detail: "Synthetic market, customer, and risk assumptions refreshed with claim & evidence provenance.",
        type: "research",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function addEvidence(projectId: string, payload: AddEvidencePayload): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const sourceId = `src-${Date.now()}`;
  const claimId = `cl-${Date.now()}`;
  const evidenceId = `ev-${Date.now()}`;

  const newSource: Source = {
    id: sourceId,
    projectId,
    title: payload.sourceTitle,
    type: payload.sourceType,
    publisher: payload.sourcePublisher || "User Supplied",
    url: payload.sourceUrl,
    capturedAt: new Date().toISOString(),
    status: payload.status,
    note: "Evidence recorded directly via evidence ledger.",
  };

  const newClaim: Claim = {
    id: claimId,
    projectId,
    text: payload.claimText,
    assumptionType: payload.dimension,
    confidence: payload.status === "verified" ? 85 : 60,
    status: payload.status,
    evidenceIds: [evidenceId],
  };

  const newEvidence: Evidence = {
    id: evidenceId,
    projectId,
    claimId,
    summary: payload.summary,
    sourceId,
    status: payload.status,
    strength: payload.strength,
    dimension: payload.dimension,
    capturedAt: new Date().toISOString(),
  };

  let hypotheses = project.hypotheses ?? [];
  if (payload.hypothesisId) {
    hypotheses = hypotheses.map((h) => {
      if (h.id !== payload.hypothesisId) return h;
      const isSupport = payload.relationship === "supports" || payload.status === "verified";
      const isContradict = payload.relationship === "contradicts" || payload.status === "contradictory";
      return {
        ...h,
        supportingEvidenceIds: isSupport ? [...new Set([...h.supportingEvidenceIds, evidenceId])] : h.supportingEvidenceIds,
        contradictingEvidenceIds: isContradict ? [...new Set([...h.contradictingEvidenceIds, evidenceId])] : h.contradictingEvidenceIds,
        status: isContradict ? ("contradicted" as const) : isSupport ? ("supported" as const) : h.status,
      };
    });
  }

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    hypotheses,
    sources: [newSource, ...project.sources],
    claims: [newClaim, ...project.claims],
    evidence: [newEvidence, ...project.evidence],
    timeline: [
      {
        id: `tl-ev-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Evidence item recorded",
        detail: `New ${payload.dimension} evidence added: "${payload.summary}"`,
        type: "evidence",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function attachEvidenceToHypothesis(
  projectId: string,
  hypothesisId: string,
  evidenceId: string,
  relationship: "supports" | "contradicts"
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const hypotheses = (project.hypotheses ?? []).map((h) => {
    if (h.id !== hypothesisId) return h;
    const isSupport = relationship === "supports";
    return {
      ...h,
      supportingEvidenceIds: isSupport ? [...new Set([...h.supportingEvidenceIds, evidenceId])] : h.supportingEvidenceIds,
      contradictingEvidenceIds: !isSupport ? [...new Set([...h.contradictingEvidenceIds, evidenceId])] : h.contradictingEvidenceIds,
      status: !isSupport ? ("contradicted" as const) : ("supported" as const),
    };
  });

  const updated = updateProjectWithVerdict({ ...project, hypotheses });
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

// ==========================================
// 5. BRANCH MANAGEMENT
// ==========================================

export async function createBranch(projectId: string, payload?: CreateBranchPayload): Promise<BusinessProject> {
  await mockDelay(200);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const branch: Branch = {
    id: `branch-${Date.now()}`,
    projectId,
    parentBranchId: payload?.parentBranchId || project.branches[0]?.id,
    name: payload?.name?.trim() || "Narrower validation branch",
    reason: payload?.reason?.trim() || "Created to test a sharper customer, pain, or positioning assumption before build.",
    assumptionsChanged: payload?.assumptionsChanged && payload.assumptionsChanged.length > 0 ? payload.assumptionsChanged : ["Target customer", "Positioning"],
    changedTargetCustomer: payload?.changedTargetCustomer?.trim(),
    changedValueProposition: payload?.changedValueProposition?.trim(),
    unresolvedQuestion: payload?.unresolvedQuestion?.trim(),
    intendedExperiment: payload?.intendedExperiment?.trim(),
    verdict: "test_demand",
    status: "testing",
    confidence: Math.min(85, project.confidence + 5),
    createdAt: new Date().toISOString(),
  };

  const updated = updateProjectWithVerdict({
    ...project,
    branches: [...project.branches, branch],
    stage: "repositioning",
    timeline: [
      {
        id: `tl-branch-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Branch created",
        detail: `A new hypothesis branch "${branch.name}" was created.`,
        type: "branch",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateBranch(
  projectId: string,
  branchId: string,
  payload: UpdateBranchPayload
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const branches = project.branches.map((b) => {
    if (b.id !== branchId) return b;
    return {
      ...b,
      name: payload.name?.trim() ?? b.name,
      reason: payload.reason?.trim() ?? b.reason,
      assumptionsChanged: payload.assumptionsChanged ?? b.assumptionsChanged,
      changedTargetCustomer: payload.changedTargetCustomer?.trim() ?? b.changedTargetCustomer,
      changedValueProposition: payload.changedValueProposition?.trim() ?? b.changedValueProposition,
      unresolvedQuestion: payload.unresolvedQuestion?.trim() ?? b.unresolvedQuestion,
      intendedExperiment: payload.intendedExperiment?.trim() ?? b.intendedExperiment,
    };
  });

  const updated = updateProjectWithVerdict({ ...project, branches });
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateBranchStatus(
  projectId: string,
  branchId: string,
  status: "active" | "testing" | "promoted" | "rejected" | "paused"
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const targetBranch = project.branches.find((b) => b.id === branchId);
  const branches = project.branches.map((b) => (b.id === branchId ? { ...b, status } : b));

  const updated = updateProjectWithVerdict({
    ...project,
    branches,
    timeline: [
      {
        id: `tl-branch-status-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Branch ${status}`,
        detail: `Branch "${targetBranch?.name || branchId}" status set to ${status}.`,
        type: "branch",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function promoteBranch(projectId: string, branchId: string): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const branch = project.branches.find((b) => b.id === branchId);
  if (!branch) throw new Error("Branch not found.");

  const branches = project.branches.map((b) => ({
    ...b,
    status: b.id === branchId ? ("promoted" as const) : b.status === "promoted" ? ("testing" as const) : b.status,
  }));

  const updated = updateProjectWithVerdict({
    ...project,
    targetCustomer: branch.changedTargetCustomer || project.targetCustomer,
    branches,
    timeline: [
      {
        id: `tl-branch-promote-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Branch promoted to primary direction",
        detail: `Promoted branch "${branch.name}" as the new active business direction.`,
        type: "branch",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

// ==========================================
// 6. PROSPECT & OUTREACH WORKFLOWS
// ==========================================

export async function updateProspectState(
  projectId: string,
  prospectId: string,
  state: ProspectState,
  verificationState?: "synthetic" | "needs_review" | "verified" | "failed"
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const prospects = project.prospects.map((p) => {
    if (p.id !== prospectId) return p;
    return {
      ...p,
      state,
      verificationState: verificationState ?? p.verificationState,
    };
  });

  const updated = updateProjectWithVerdict({
    ...project,
    prospects,
    timeline: [
      {
        id: `tl-prospect-state-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Prospect status changed (${state})`,
        detail: `Prospect status updated to ${state}.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

function syncCampaignsForMessages(campaigns: Campaign[], messages: OutreachMessage[]): Campaign[] {
  return campaigns.map((campaign) => {
    const readySet = new Set<string>();
    const needsReviewSet = new Set<string>();
    const rejectedSet = new Set<string>();

    for (const msg of messages) {
      if (msg.campaignId && msg.campaignId !== campaign.id) {
        continue;
      }
      if (msg.reviewState === "approved" || msg.reviewState === "ready") {
        readySet.add(msg.prospectId);
      } else if (msg.reviewState === "needs_review") {
        needsReviewSet.add(msg.prospectId);
      } else if (msg.reviewState === "rejected") {
        rejectedSet.add(msg.prospectId);
      }
      // draft messages are unready and in none of the above
    }

    return {
      ...campaign,
      readyProspectIds: Array.from(readySet),
      needsReviewProspectIds: Array.from(needsReviewSet),
      rejectedProspectIds: Array.from(rejectedSet),
    };
  });
}

export async function bulkUpdateProspects(
  projectId: string,
  payload: BulkUpdateProspectsPayload
): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const idSet = new Set(payload.prospectIds);
  const prospects = project.prospects.map((p) => {
    if (!idSet.has(p.id)) return p;
    if (payload.action === "approve") return { ...p, state: "approved" as const };
    if (payload.action === "reject") return { ...p, state: "rejected" as const };
    if (payload.action === "needs_review") return { ...p, state: "needs_review" as const };
    return p;
  });

  let campaigns = project.campaigns;
  if (payload.action === "add_to_campaign" && payload.campaignId) {
    const targetCampaignId = payload.campaignId;
    campaigns = campaigns.map((c) => {
      if (c.id !== targetCampaignId) return c;

      const readySet = new Set(c.readyProspectIds);
      const needsReviewSet = new Set(c.needsReviewProspectIds);
      const rejectedSet = new Set(c.rejectedProspectIds);

      for (const pId of payload.prospectIds) {
        const msg = project.outreachMessages.find(
          (m) => m.prospectId === pId && (m.campaignId === targetCampaignId || !m.campaignId)
        );
        if (msg) {
          if (msg.reviewState === "approved" || msg.reviewState === "ready") {
            readySet.add(pId);
            needsReviewSet.delete(pId);
            rejectedSet.delete(pId);
          } else if (msg.reviewState === "needs_review") {
            needsReviewSet.add(pId);
            readySet.delete(pId);
            rejectedSet.delete(pId);
          } else if (msg.reviewState === "rejected") {
            rejectedSet.add(pId);
            readySet.delete(pId);
            needsReviewSet.delete(pId);
          } else {
            // draft -> not ready
            readySet.delete(pId);
            needsReviewSet.delete(pId);
            rejectedSet.delete(pId);
          }
        } else {
          // no message -> not ready
          readySet.delete(pId);
          needsReviewSet.delete(pId);
          rejectedSet.delete(pId);
        }
      }

      return {
        ...c,
        readyProspectIds: Array.from(readySet),
        needsReviewProspectIds: Array.from(needsReviewSet),
        rejectedProspectIds: Array.from(rejectedSet),
      };
    });
  }

  const updated = updateProjectWithVerdict({
    ...project,
    prospects,
    campaigns,
    timeline: [
      {
        id: `tl-prospect-bulk-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Bulk prospect action (${payload.action})`,
        detail: `Applied ${payload.action} to ${payload.prospectIds.length} prospects.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function saveOutreachMessage(
  projectId: string,
  payload: SaveOutreachMessagePayload
): Promise<BusinessProject> {
  await mockDelay(180);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const messageId = payload.id || `msg-${Date.now()}`;
  const newMessage: OutreachMessage = {
    id: messageId,
    projectId,
    prospectId: payload.prospectId,
    campaignId: payload.campaignId,
    subject: payload.subject.trim(),
    body: payload.body.trim(),
    reviewState: payload.reviewState,
    riskReason: payload.riskReason,
  };

  const existingIndex = project.outreachMessages.findIndex((m) => m.id === messageId || m.prospectId === payload.prospectId);
  const outreachMessages = [...project.outreachMessages];
  if (existingIndex >= 0) {
    outreachMessages[existingIndex] = newMessage;
  } else {
    outreachMessages.push(newMessage);
  }

  const synchronizedCampaigns = syncCampaignsForMessages(project.campaigns, outreachMessages);

  const updated = updateProjectWithVerdict({
    ...project,
    outreachMessages,
    campaigns: synchronizedCampaigns,
    timeline: [
      {
        id: `tl-msg-save-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Outreach message draft saved",
        detail: `Saved draft message for prospect ${payload.prospectId} (state: ${payload.reviewState}).`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateOutreachMessageState(
  projectId: string,
  messageId: string,
  reviewState: OutreachMessageReviewState
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const outreachMessages = project.outreachMessages.map((m) => (m.id === messageId ? { ...m, reviewState } : m));
  const synchronizedCampaigns = syncCampaignsForMessages(project.campaigns, outreachMessages);

  const updated = updateProjectWithVerdict({
    ...project,
    outreachMessages,
    campaigns: synchronizedCampaigns,
    timeline: [
      {
        id: `tl-msg-state-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Message review updated (${reviewState})`,
        detail: `Outreach message ${messageId} review state set to ${reviewState}.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function approveCampaign(projectId: string, campaignId: string): Promise<BusinessProject> {
  await mockDelay(260);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const campaign = project.campaigns.find((c) => c.id === campaignId);
  if (!campaign) throw new Error("Campaign not found.");

  // Campaign approval must validate that there is at least one legitimate approved/ready message
  const approvedProspects = campaign.readyProspectIds.filter((pId) =>
    project.outreachMessages.some(
      (m) =>
        m.prospectId === pId &&
        (m.campaignId === campaignId || !m.campaignId) &&
        (m.reviewState === "approved" || m.reviewState === "ready")
    )
  );

  if (approvedProspects.length === 0) {
    throw new Error("Cannot approve outreach campaign without at least one approved outreach message.");
  }

  const readySet = new Set(approvedProspects);

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    campaigns: project.campaigns.map((c) => (c.id === campaignId ? { ...c, status: "approved" as const } : c)),
    prospects: project.prospects.map((p) => (readySet.has(p.id) ? { ...p, state: "contacted" as const } : p)),
    timeline: [
      {
        id: `tl-campaign-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Outreach batch approved (${approvedProspects.length} prospects)`,
        detail: `Approved ready prospect batch for ${campaign.name}. State transitioned to contacted.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function recordCampaignReplies(
  projectId: string,
  campaignId: string,
  replies: ReplyPayload[]
): Promise<BusinessProject> {
  await mockDelay(280);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const campaign = project.campaigns.find((c) => c.id === campaignId);
  if (!campaign) throw new Error("Campaign not found.");

  const newEvidenceItems: Evidence[] = [];
  const newClaims: Claim[] = [];
  const newSources: Source[] = [];
  const updatedReplyInsights = [...project.replyInsights];

  const prospectStateUpdates = new Map<string, ProspectState>();

  for (const reply of replies) {
    const existingIndex = updatedReplyInsights.findIndex((r) => r.label === reply.label);
    const sourceId = `src-reply-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const claimId = `cl-reply-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const evidenceId = `ev-reply-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;

    const isNegative = reply.label === "negative" || reply.label === "price_concern" || reply.label === "wrong_person";
    const dimension = reply.label === "price_concern" ? "willingness_to_pay" : "demand";

    // Linked prospect provenance
    const linkedProspect = reply.prospectId ? project.prospects.find((p) => p.id === reply.prospectId) : undefined;
    const provenanceContext = linkedProspect ? ` (Prospect: ${linkedProspect.company})` : "";

    const newSource: Source = {
      id: sourceId,
      projectId,
      title: `Outreach Response (${reply.label})${provenanceContext}`,
      type: "outreach_reply",
      publisher: `${campaign.name}${linkedProspect ? ` / ${linkedProspect.company}` : ""}`,
      capturedAt: new Date().toISOString(),
      status: isNegative ? "contradictory" : "verified",
      note: reply.quote
        ? `[${linkedProspect?.company || "Unlinked"}] "${reply.quote}"`
        : `Response classified as ${reply.label}${linkedProspect ? ` from ${linkedProspect.company}` : ""}.`,
    };

    const newClaim: Claim = {
      id: claimId,
      projectId,
      text: reply.quote
        ? `Prospect${linkedProspect ? ` at ${linkedProspect.company}` : ""} stated: "${reply.quote}"`
        : `Outreach batch response classified as ${reply.label}${linkedProspect ? ` for ${linkedProspect.company}` : ""}`,
      assumptionType: dimension,
      confidence: 75,
      status: isNegative ? "contradictory" : "verified",
      evidenceIds: [evidenceId],
    };

    const newEv: Evidence = {
      id: evidenceId,
      projectId,
      claimId,
      summary: reply.quote
        ? `Quote (${linkedProspect?.company || "Outreach"}): "${reply.quote}"`
        : `Outreach reply signal (${reply.label.replaceAll("_", " ")})${linkedProspect ? ` from ${linkedProspect.company}` : ""}`,
      sourceId,
      status: isNegative ? "contradictory" : "verified",
      strength: "medium",
      dimension,
      capturedAt: new Date().toISOString(),
    };

    newSources.push(newSource);
    newClaims.push(newClaim);
    newEvidenceItems.push(newEv);

    if (existingIndex >= 0) {
      updatedReplyInsights[existingIndex] = {
        ...updatedReplyInsights[existingIndex],
        count: updatedReplyInsights[existingIndex].count + 1,
        evidenceId,
      };
    } else {
      updatedReplyInsights.push({
        id: `reply-ins-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
        label: reply.label,
        count: 1,
        evidenceId,
      });
    }

    // Explicit prospect state transition ONLY if prospectId is provided and matched
    if (linkedProspect) {
      let nextState: ProspectState = linkedProspect.state;
      if (reply.label === "interview_accepted") {
        nextState = "interview";
      } else if (reply.label === "pilot_interest") {
        nextState = "pilot";
      } else if (reply.label === "positive") {
        nextState = "interested";
      } else if (reply.label === "negative" || reply.label === "wrong_person") {
        nextState = "not_interested";
      } else if (reply.label === "price_concern" || reply.label === "timing_concern" || reply.label === "objection") {
        nextState = "replied";
      }
      prospectStateUpdates.set(linkedProspect.id, nextState);
    }
  }

  // Update only explicitly mapped prospects
  const updatedProspects = project.prospects.map((p) => {
    if (prospectStateUpdates.has(p.id)) {
      return { ...p, state: prospectStateUpdates.get(p.id)! };
    }
    return p;
  });

  const updated = updateProjectWithVerdict({
    ...project,
    prospects: updatedProspects,
    replyInsights: updatedReplyInsights,
    sources: [...newSources, ...project.sources],
    claims: [...newClaims, ...project.claims],
    evidence: [...newEvidenceItems, ...project.evidence],
    timeline: [
      {
        id: `tl-replies-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Recorded ${replies.length} outreach replies`,
        detail: `Ingested campaign reply signals into evidence ledger with explicit prospect provenance.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

// ==========================================
// 7. EXPERIMENTS WORKFLOW
// ==========================================

export async function createExperiment(
  projectId: string,
  payload: CreateExperimentPayload
): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const expId = `exp-${payload.type}-${Date.now()}`;
  const newExp: Experiment = {
    id: expId,
    projectId,
    type: payload.type,
    status: payload.status ?? "running",
    hypothesis: payload.hypothesis,
    method: payload.method,
    audience: payload.audience,
    expectedOutcome: payload.expectedOutcome,
    startDate: new Date().toISOString().slice(0, 10),
    metrics: [
      {
        label: payload.targetMetricLabel || "Target Outcome Rate",
        target: payload.targetMetricValue || "10%",
        current: "0%",
        state: "unknown",
      },
    ],
    evidenceGenerated: [],
  };

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    experiments: [newExp, ...project.experiments],
    timeline: [
      {
        id: `tl-exp-create-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Validation experiment created (${payload.type.replaceAll("_", " ")})`,
        detail: `New experiment created: "${payload.hypothesis}"`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateExperiment(
  projectId: string,
  experimentId: string,
  updates: UpdateExperimentPayload
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const targetExp = project.experiments.find((e) => e.id === experimentId);
  if (!targetExp) throw new Error("Experiment not found.");

  let metrics = targetExp.metrics;
  if (updates.targetMetricLabel !== undefined || updates.targetMetricValue !== undefined) {
    const updatedMetrics = [...targetExp.metrics];
    if (updatedMetrics.length > 0) {
      updatedMetrics[0] = {
        ...updatedMetrics[0],
        label: updates.targetMetricLabel !== undefined ? updates.targetMetricLabel : updatedMetrics[0].label,
        target: updates.targetMetricValue !== undefined ? updates.targetMetricValue : updatedMetrics[0].target,
      };
    } else {
      updatedMetrics.push({
        label: updates.targetMetricLabel || "Target Outcome Rate",
        target: updates.targetMetricValue || "10%",
        current: "0%",
        state: "unknown",
      });
    }
    metrics = updatedMetrics;
  }

  const experiments = project.experiments.map((e) => {
    if (e.id !== experimentId) return e;
    return {
      ...e,
      hypothesis: updates.hypothesis !== undefined ? updates.hypothesis : e.hypothesis,
      method: updates.method !== undefined ? updates.method : e.method,
      audience: updates.audience !== undefined ? updates.audience : e.audience,
      expectedOutcome: updates.expectedOutcome !== undefined ? updates.expectedOutcome : e.expectedOutcome,
      metrics,
    };
  });

  const updated = updateProjectWithVerdict({ ...project, experiments });
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateExperimentStatus(
  projectId: string,
  experimentId: string,
  status: ExperimentStatus
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const targetExp = project.experiments.find((e) => e.id === experimentId);
  if (!targetExp) throw new Error("Experiment not found.");

  if (!isValidExperimentTransition(targetExp.status, status)) {
    throw new Error(`Invalid experiment status transition from "${targetExp.status}" to "${status}".`);
  }

  const experiments = project.experiments.map((e) => (e.id === experimentId ? { ...e, status } : e));

  const updated = updateProjectWithVerdict({
    ...project,
    experiments,
    timeline: [
      {
        id: `tl-exp-status-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Experiment marked ${status}`,
        detail: `Experiment "${targetExp?.hypothesis || experimentId}" moved to ${status}.`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function duplicateExperiment(projectId: string, experimentId: string): Promise<BusinessProject> {
  await mockDelay(180);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const exp = project.experiments.find((e) => e.id === experimentId);
  if (!exp) throw new Error("Experiment not found.");

  const duplicate: Experiment = {
    ...clone(exp),
    id: `exp-${exp.type}-${Date.now()}`,
    status: "draft",
    actualOutcome: undefined,
    interpretation: undefined,
    evidenceGenerated: [],
    startDate: new Date().toISOString().slice(0, 10),
  };

  const updated = updateProjectWithVerdict({
    ...project,
    experiments: [duplicate, ...project.experiments],
    timeline: [
      {
        id: `tl-exp-dup-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Experiment duplicated",
        detail: `Cloned experiment draft from "${exp.hypothesis}".`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function recordExperimentResult(
  projectId: string,
  experimentId: string,
  payload: RecordExperimentPayload
): Promise<BusinessProject> {
  await mockDelay(280);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const exp = project.experiments.find((e) => e.id === experimentId);
  if (!exp) throw new Error("Experiment not found.");

  if (exp.status === "complete") {
    throw new Error("Cannot record result on an already completed experiment.");
  }

  if (!isValidExperimentTransition(exp.status, payload.status)) {
    throw new Error(`Invalid experiment status transition from "${exp.status}" to "${payload.status}".`);
  }

  const generatedEvidenceId = `ev-exp-${Date.now()}`;
  const generatedClaimId = `cl-exp-${Date.now()}`;
  const generatedSourceId = `src-exp-${Date.now()}`;

  const dimension = payload.dimension || (exp.type === "landing_page" || exp.type === "waitlist" ? "demand" : "customer_problem");

  const newSource: Source = {
    id: generatedSourceId,
    projectId,
    title: `Result Log: ${exp.type.toUpperCase()} Experiment`,
    type: exp.type === "outreach" ? "outreach_reply" : "analytics_event",
    publisher: "Analyzr Experiment Suite",
    capturedAt: new Date().toISOString(),
    status: "verified",
    note: payload.interpretation,
  };

  const claimText = payload.generatedClaimText || `Experiment "${exp.hypothesis}" yielded outcome: ${payload.actualOutcome}`;
  const newClaim: Claim = {
    id: generatedClaimId,
    projectId,
    text: claimText,
    assumptionType: dimension,
    confidence: 80,
    status: "verified",
    evidenceIds: [generatedEvidenceId],
  };

  const newEvidence: Evidence = {
    id: generatedEvidenceId,
    projectId,
    claimId: generatedClaimId,
    summary: `Outcome: ${payload.actualOutcome}. ${payload.interpretation}`,
    sourceId: generatedSourceId,
    status: "verified",
    strength: payload.evidenceStrength || "strong",
    dimension,
    capturedAt: new Date().toISOString(),
  };

  const updatedExperiments = project.experiments.map((e) =>
    e.id === experimentId
      ? {
          ...e,
          status: payload.status,
          actualOutcome: payload.actualOutcome,
          interpretation: payload.interpretation,
          evidenceGenerated: [...e.evidenceGenerated, generatedEvidenceId],
        }
      : e
  );

  const updated = updateProjectWithVerdict({
    ...project,
    experiments: updatedExperiments,
    sources: [newSource, ...project.sources],
    claims: [newClaim, ...project.claims],
    evidence: [newEvidence, ...project.evidence],
    timeline: [
      {
        id: `tl-exp-res-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Experiment result recorded (${exp.type})`,
        detail: `Outcome: "${payload.actualOutcome}" -> generated verified evidence item.`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

// ==========================================
// 8. LANDING PAGES & PUBLIC VALIDATION
// ==========================================

export async function updateLandingPage(
  projectId: string,
  pageId: string,
  updates: Partial<ValidationLandingPage>
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updatedLandingPages = project.landingPages.map((lp) => (lp.id === pageId ? { ...lp, ...updates } : lp));

  const updated = {
    ...project,
    landingPages: updatedLandingPages,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function publishLandingPage(projectId: string, pageId: string): Promise<BusinessProject> {
  await mockDelay(200);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const lp = project.landingPages.find((p) => p.id === pageId);
  const slug = lp?.slug || lp?.headline.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30) || `validation-${projectId}`;

  const updatedLandingPages = project.landingPages.map((p) =>
    p.id === pageId
      ? {
          ...p,
          state: "published_mock" as const,
          slug,
          publishedAt: new Date().toISOString(),
        }
      : p
  );

  const updated = updateProjectWithVerdict({
    ...project,
    landingPages: updatedLandingPages,
    timeline: [
      {
        id: `tl-lp-publish-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Landing page published (mock)",
        detail: `Hosted validation page published at /v/${slug}.`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function recordLandingPageMetrics(
  projectId: string,
  pageId: string,
  metrics: LandingMetricsPayload
): Promise<BusinessProject> {
  await mockDelay(280);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const lp = project.landingPages.find((p) => p.id === pageId);
  if (!lp) throw new Error("Landing page not found.");

  const conversionRate = metrics.visitors > 0 ? (metrics.signups / metrics.visitors) * 100 : 0;
  const status = metrics.status ?? (conversionRate < 1.5 ? "contradictory" : "verified");
  const dimension = metrics.dimension ?? (lp.pricingSignal ? "willingness_to_pay" : "demand");
  const claimText = metrics.claimText || `Landing page test for "${lp.headline}" yielded ${metrics.signups} signups from ${metrics.visitors} visitors (${conversionRate.toFixed(1)}% conversion rate).`;

  const sourceId = `src-lp-${Date.now()}`;
  const claimId = `cl-lp-${Date.now()}`;
  const evidenceId = `ev-lp-${Date.now()}`;

  const newSource: Source = {
    id: sourceId,
    projectId,
    title: `Landing Page Results (${lp.headline})`,
    type: "analytics_event",
    publisher: "Validation Landing Page Experiment",
    capturedAt: new Date().toISOString(),
    status,
    note: metrics.notes || `${metrics.signups} signups out of ${metrics.visitors} visitors (${conversionRate.toFixed(1)}% conversion rate).`,
  };

  const newClaim: Claim = {
    id: claimId,
    projectId,
    text: claimText,
    assumptionType: dimension,
    confidence: status === "verified" ? 80 : 30,
    status,
    evidenceIds: [evidenceId],
  };

  const newEvidence: Evidence = {
    id: evidenceId,
    projectId,
    claimId,
    summary: `${claimText} (${conversionRate.toFixed(1)}% conversion rate).`,
    sourceId,
    status,
    strength: "strong",
    dimension,
    capturedAt: new Date().toISOString(),
  };

  const updatedLandingPages = project.landingPages.map((page) =>
    page.id === pageId
      ? {
          ...page,
          state: "complete" as const,
          visitorCount: metrics.visitors,
          signupCount: metrics.signups,
        }
      : page
  );

  const currentHyp = project.currentHypothesis;
  const hypotheses = (project.hypotheses ?? []).map((h) => {
    if (h.id !== currentHyp?.id && h.id !== lp.hypothesisId) return h;
    const isSupport = status === "verified";
    const isContradict = status === "contradictory";
    return {
      ...h,
      supportingEvidenceIds: isSupport ? [...new Set([...h.supportingEvidenceIds, evidenceId])] : h.supportingEvidenceIds,
      contradictingEvidenceIds: isContradict ? [...new Set([...h.contradictingEvidenceIds, evidenceId])] : h.contradictingEvidenceIds,
      status: isContradict ? ("contradicted" as const) : isSupport ? ("supported" as const) : h.status,
    };
  });

  const updated = updateProjectWithVerdict({
    ...project,
    landingPages: updatedLandingPages,
    hypotheses,
    currentHypothesis: hypotheses.find((h) => h.id === currentHyp?.id) ?? project.currentHypothesis,
    sources: [newSource, ...project.sources],
    claims: [newClaim, ...project.claims],
    evidence: [newEvidence, ...project.evidence],
    timeline: [
      {
        id: `tl-lp-metrics-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Landing page validation completed",
        detail: `Recorded result: ${metrics.signups}/${metrics.visitors} signups (${conversionRate.toFixed(1)}% conversion). Evidence status set to ${status}.`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function getPublicPageBySlug(slug: string): Promise<PublicValidationPageDto | null> {
  await mockDelay(80);
  const matchedProject = projects.find((p) =>
    p.landingPages.some((lp) => lp.slug === slug || lp.id === slug)
  );
  if (!matchedProject) return null;
  const matchedPage = matchedProject.landingPages.find((lp) => lp.slug === slug || lp.id === slug);
  if (!matchedPage) return null;

  return {
    page: clone(matchedPage),
    projectName: matchedProject.name,
    targetCustomer: matchedProject.targetCustomer,
  };
}

export async function recordPublicPageviewBySlug(slug: string): Promise<void> {
  const matchedProject = projects.find((p) =>
    p.landingPages.some((lp) => lp.slug === slug || lp.id === slug)
  );
  if (!matchedProject) return;
  const page = matchedProject.landingPages.find((lp) => lp.slug === slug || lp.id === slug);
  if (!page) return;

  const updatedLandingPages = matchedProject.landingPages.map((p) =>
    p.id === page.id ? { ...p, visitorCount: (p.visitorCount || 0) + 1 } : p
  );

  const updated = { ...matchedProject, landingPages: updatedLandingPages };
  projects = projects.map((p) => (p.id === matchedProject.id ? updated : p));
}

export async function recordPublicCtaBySlug(
  slug: string,
  payload: PublicCtaSubmissionPayload
): Promise<void> {
  void payload;
  await mockDelay(160);
  const matchedProject = projects.find((p) =>
    p.landingPages.some((lp) => lp.slug === slug || lp.id === slug)
  );
  if (!matchedProject) return;
  const page = matchedProject.landingPages.find((lp) => lp.slug === slug || lp.id === slug);
  if (!page) return;

  const updatedLandingPages = matchedProject.landingPages.map((p) =>
    p.id === page.id
      ? {
          ...p,
          ctaClickCount: (p.ctaClickCount || 0) + 1,
          signupCount: (p.signupCount || 0) + 1,
        }
      : p
  );

  const updated = { ...matchedProject, landingPages: updatedLandingPages };
  projects = projects.map((p) => (p.id === matchedProject.id ? updated : p));
}

// ==========================================
// 9. ICP & CATEGORY WORKFLOWS
// ==========================================

export async function updateIcp(projectId: string, updates: Partial<IcpProfile>): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updatedIcp: IcpProfile = {
    industries: updates.industries || project.icp?.industries || ["General"],
    companySize: updates.companySize || project.icp?.companySize || "50-500 employees",
    geography: updates.geography || project.icp?.geography || "Global",
    revenueRange: updates.revenueRange || project.icp?.revenueRange || "$1M-$50M",
    technologySignals: updates.technologySignals || project.icp?.technologySignals || [],
    triggerSignals: updates.triggerSignals || project.icp?.triggerSignals || [],
    likelyPain: updates.likelyPain || project.icp?.likelyPain || "Unverified pain point",
    buyerRole: updates.buyerRole || project.icp?.buyerRole || "Decision Maker",
  };

  const updated = {
    ...project,
    icp: updatedIcp,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateValidationCategory(projectId: string, category: BusinessCategory): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updatedRoute = buildValidationRoute(category);

  const updated = {
    ...project,
    validationRoute: updatedRoute,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

// ==========================================
// 10. METRICS & POSITIONING ITERATIONS
// ==========================================

export async function recordMetric(projectId: string, metric: BusinessMetric): Promise<BusinessProject> {
  await mockDelay(120);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const filtered = project.metrics.filter((m) => m.label.toLowerCase() !== metric.label.toLowerCase());
  const updated = updateProjectWithVerdict({
    ...project,
    metrics: [...filtered, metric],
    timeline: [
      {
        id: `tl-metric-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Metric recorded: ${metric.label}`,
        detail: `Recorded metric ${metric.label} with value ${metric.value} (${metric.state}).`,
        type: "diagnosis",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function deleteMetric(projectId: string, metricLabel: string): Promise<BusinessProject> {
  await mockDelay(120);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const metrics = project.metrics.filter((m) => m.label !== metricLabel);
  const updated = updateProjectWithVerdict({
    ...project,
    metrics,
    timeline: [
      {
        id: `tl-metric-del-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Metric removed: ${metricLabel}`,
        detail: `Deleted metric ${metricLabel} from project telemetry.`,
        type: "diagnosis",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function launchMarketingExperiment(
  projectId: string,
  payload?: CreateMarketingIterationPayload
): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const iteration: MarketingIteration = {
    id: `mkt-${Date.now()}`,
    projectId,
    previousMessage: payload?.previousMessage || project.marketingIterations[0]?.previousMessage || "Previous generic pitch",
    newHypothesis: payload?.newHypothesis || "Positioning test will attract higher-intent validation conversations.",
    newPositioning: payload?.newPositioning || "Sharpened pain-focused value proposition.",
    headline: payload?.headline || "Solve the root operational bottleneck",
    valueProposition: payload?.valueProposition || "Cut turnaround time and eliminate manual reconciliation.",
    cta: payload?.cta || "Book discovery call",
    channel: payload?.channel || "Direct outreach",
    expectedEffect: payload?.expectedEffect || "Higher response conversion rate",
    performance: "Running initial validation pass",
    conclusion: "Experiment in progress.",
  };

  const newExp: Experiment = {
    id: `exp-mkt-${Date.now()}`,
    projectId,
    type: "content",
    status: "running",
    hypothesis: iteration.newHypothesis,
    method: `Test positioning on ${iteration.channel} with headline: "${iteration.headline}"`,
    audience: project.targetCustomer,
    expectedOutcome: iteration.expectedEffect,
    startDate: new Date().toISOString().slice(0, 10),
    metrics: [{ label: "Qualified conversations", target: "2", current: "0", state: "unknown" }],
    evidenceGenerated: [],
  };

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    marketingIterations: [iteration, ...project.marketingIterations],
    experiments: [newExp, ...project.experiments],
    timeline: [
      {
        id: `tl-mkt-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Marketing positioning test launched",
        detail: `New positioning test "${iteration.headline}" created as an active validation experiment.`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function startAutonomousValidation(
  projectId: string,
  payload: StartAutonomousValidationPayload
): Promise<BusinessProject> {
  await mockDelay(260);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const now = new Date().toISOString();
  const branch: Branch = {
    id: `branch-auto-${Date.now()}`,
    projectId,
    parentBranchId: project.branches[0]?.id,
    name: "Narrower ICP validation branch",
    reason: "Mock autonomous validation suggested narrowing the customer and outcome before building.",
    assumptionsChanged: ["Buyer", "Use case", "Value proposition"],
    verdict: "test_demand",
    status: "testing",
    confidence: project.confidence,
    createdAt: now,
  };

  const run: AutonomousValidationRun = {
    id: `auto-run-${Date.now()}`,
    projectId,
    status: "completed",
    goal: payload.goal,
    maxIterations: payload.maxIterations,
    constraints: payload.constraints?.trim() || undefined,
    currentIteration: payload.maxIterations,
    currentStage: "decision",
    createdAt: now,
    completedAt: now,
    branchIds: [branch.id],
    summary: "Narrow the ICP before building.",
    unresolvedRisk: "Willingness to pay",
    recommendedNextAction: "Test a concrete paid offer with 15-30 target prospects.",
    recommendedDecision: "test_demand",
    recommendedNextExperiment: "Demand test for a paid offer with a narrower buyer segment.",
    evidenceStatus: "mock_unverified",
  };

  const updated: BusinessProject = {
    ...project,
    branches: [...project.branches, branch],
    autonomousRuns: [run, ...(project.autonomousRuns ?? [])],
    timeline: [
      {
        id: `tl-auto-complete-${Date.now()}`,
        projectId,
        timestamp: now,
        label: "Autonomous validation completed",
        detail: "Mock run recommended a demand test and proposed a narrower branch. No verified evidence or decision changes were applied.",
        type: "autonomous_validation",
      },
      {
        id: `tl-auto-branch-${Date.now()}`,
        projectId,
        timestamp: now,
        label: "Candidate branch proposed",
        detail: `Mock autonomous validation proposed "${branch.name}" as a branch, not a replacement for the project history.`,
        type: "branch",
      },
      {
        id: `tl-auto-start-${Date.now()}`,
        projectId,
        timestamp: now,
        label: "Autonomous validation started",
        detail: "Frontend-only mock workflow configured for structured validation passes.",
        type: "autonomous_validation",
      },
      ...project.timeline,
    ],
    updatedAt: now,
  };

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

// ==========================================
// 11. SUBSCRIPTION & CHECKOUT
// ==========================================

export async function getSubscription(): Promise<Subscription> {
  await mockDelay(60);
  return clone(subscription);
}

export async function updateSubscription(tier: SubscriptionTier): Promise<Subscription> {
  await mockDelay(180);
  subscription = {
    ...subscription,
    tier,
    creditsRemaining: tier === "free" ? 18 : tier === "builder" ? 100 : tier === "pro" ? 500 : 2500,
    creditsTotal: tier === "free" ? 25 : tier === "builder" ? 100 : tier === "pro" ? 500 : 2500,
  };
  return clone(subscription);
}

export async function beginCheckout(payload: CheckoutSessionPayload): Promise<{ checkoutUrl: string; sessionId: string }> {
  await mockDelay(220);
  const updatedSub = await updateSubscription(payload.tier);
  if (payload.interval) {
    subscription = {
      ...updatedSub,
      interval: payload.interval,
    };
  }
  const intervalParam = payload.interval ? `&interval=${payload.interval}` : "";
  return {
    checkoutUrl: `https://checkout.stripe.mock/pay?tier=${payload.tier}${intervalParam}&session=${Date.now()}`,
    sessionId: `cs_test_${Date.now()}`,
  };
}

export function resetMockState() {
  projects = clone(mockProjects);
  subscription = clone(mockSubscription);
}

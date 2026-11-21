import type {
  AutonomousValidationRun,
  Branch,
  BusinessHypothesis,
  BusinessMetric,
  BusinessProject,
  DecisionState,
  HypothesisStatus,
  MarketingIteration,
  ProjectDraft,
} from "../../domain/project";
import type { BusinessCategory, Campaign, IcpProfile, OutreachMessage, OutreachMessageReviewState, Prospect, ProspectState } from "../../domain/demand";
import type { Claim, Evidence, Source } from "../../domain/evidence";
import { classifyExperimentResult, type Experiment, type ExperimentStatus, type ValidationLandingPage, isValidExperimentTransition } from "../../domain/experiment";
import { buildValidationRoute } from "../../domain/validationStrategy";
import { formatIcpAudience, isGenericAudience, resolveAudienceLabel } from "../../domain/audience";
import type { Subscription, SubscriptionTier } from "../../domain/subscription";
import type {
  AddEvidencePayload,
  BulkUpdateProspectsPayload,
  CheckoutSessionPayload,
  CreateBranchPayload,
  CreateCampaignPayload,
  CreateExperimentPayload,
  CreateHypothesisPayload,
  CreateMarketingIterationPayload,
  CreateProspectPayload,
  DraftOutreachMessagePayload,
  DraftOutreachMessageResponse,
  LandingMetricsPayload,
  PromoteBranchPayload,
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
import type { CustomDomain, AddCustomDomainPayload, VerifyCustomDomainResponse } from "../../types/customDomain";
import { createMockProject, mockProjects, mockSubscription } from "../../mocks/mockProjects";
import { mockDelay, shouldMockFail } from "./mockTransport";
import { evaluateProjectVerdict } from "../../domain/verdictEngine";
import { computeProjectDimensionScores, resolveEvidenceProvenance } from "../../domain/certainty";
import { parseInboundReply } from "../../features/validation/replySynthesizer";
import { getResearchProvider } from "../research/researchProvider";

let projects = [...mockProjects];
let subscription: Subscription = { ...mockSubscription };

export function getDailyCreditsForTier(tier: SubscriptionTier): number {
  switch (tier) {
    case "builder":
      return 100;
    case "pro":
      return 500;
    case "team":
      return 2500;
    case "free":
    default:
      return 25;
  }
}

export function ensureDailyReset(): void {
  const today = new Date().toISOString().slice(0, 10);
  if (!subscription.lastCreditReset || subscription.lastCreditReset < today) {
    subscription.creditsTotal = getDailyCreditsForTier(subscription.tier);
    subscription.creditsRemaining = subscription.creditsTotal;
    subscription.lastCreditReset = today;
  }
}

export function deductCredits(amount: number = 1): void {
  ensureDailyReset();
  if (subscription.creditsRemaining < amount) {
    throw new Error("Daily credit limit reached. Credits replenish daily at 00:00 UTC, or upgrade your plan.");
  }
  subscription.creditsRemaining -= amount;
}

export function setMockSubscription(newSub: Partial<Subscription>): void {
  subscription = {
    ...subscription,
    ...newSub,
  };
}

function clone<T>(val: T): T {
  return structuredClone(val);
}

function updateProjectWithVerdict(project: BusinessProject): BusinessProject {
  const evalResult = evaluateProjectVerdict(project);
  const evidenceStrength = computeProjectDimensionScores(project);
  const userDecision = project.userDecision;
  const userProvenance = project.userDecisionProvenance;

  return {
    ...project,
    confidence: evalResult.confidence,
    health: evalResult.health,
    evidenceStrength,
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
  deductCredits(1);
  const project = updateProjectWithVerdict(createMockProject(draft));
  projects = [project, ...projects];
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
    analysisContext: payload.analysisContext
      ? { ...project.analysisContext, subjectType: project.analysisContext?.subjectType || "IDEA", primaryGoal: project.analysisContext?.primaryGoal || "VALIDATE_DEMAND", subjectDescription: project.analysisContext?.subjectDescription || project.originalIdea, ...payload.analysisContext }
      : project.analysisContext,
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
  if (payload.decision === "build" && project.recommendedDecision !== "build") {
    throw new Error("Build requires a successful linked test with observed or committed buyer action and a source link.");
  }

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

export async function runResearch(
  projectId: string,
  options?: { provider?: "synthetic" | "verified"; focus?: string; isInitialPipeline?: boolean }
): Promise<BusinessProject> {
  await mockDelay(350);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  if (!options?.isInitialPipeline) {
    deductCredits(1);
  }

  const provider = getResearchProvider(options?.provider);
  const result = await provider.executeResearch(project, options);
  const externallyDiscoveredEvidence = result.sources
    .filter((source) => source.status === "verified" || source.status === "retrieved")
    .map((source) => `Externally retrieved: ${source.title}`);

  const target = resolveAudienceLabel(project);
  const populatedMarket = !result.requiresUserSources
    ? {
        ...project.market,
        maturity: project.market.maturity === "unknown" ? ("growing" as const) : project.market.maturity,
        trendDirection: project.market.trendDirection === "unclear" ? ("up" as const) : project.market.trendDirection,
        segmentAttractiveness: project.market.segmentAttractiveness > 0 ? project.market.segmentAttractiveness : 68,
        signals:
          project.market.signals.length > 0
            ? project.market.signals
            : [
                `${target} report recurring manual workflow delays for ${project.name}`,
                `Budget owners actively evaluate ROI-positive automation under $500/mo`,
              ],
      }
    : project.market;

  const populatedCustomer = !result.requiresUserSources
    ? {
        ...project.customer,
        urgency: project.customer.urgency === "low" ? ("medium" as const) : project.customer.urgency,
        pains:
          project.customer.pains.length > 0
            ? project.customer.pains
            : [
                `${target} lose hours each week to fragmented spreadsheets and manual reconciliation`,
                `Lack of auditability creates late-stage approval bottlenecks`,
              ],
      }
    : project.customer;

  const populatedCompetitors =
    !result.requiresUserSources && project.competitors.length === 0
      ? [
          {
            id: `comp-${projectId}-1`,
            name: "Manual Spreadsheets & Status Quo",
            positioning: `Default internal workflow currently used by ${target}`,
            features: ["Flexible ad-hoc templates", "Zero software license cost"],
            strengths: ["Familiarity with zero procurement approval"],
            weaknesses: ["High manual error rate", "Poor auditability at scale"],
            pricing: "Internal labor cost",
            targetCustomer: target,
            overlap: 80,
            threatLevel: "high" as const,
            differentiationOpportunities: [
              "Zero-setup automated exception flagging",
              "Direct proof of time saved within 15 minutes",
            ],
            dataStatus: "synthetic" as const,
          },
          {
            id: `comp-${projectId}-2`,
            name: "Legacy Point Suites",
            positioning: "Heavyweight enterprise software with multi-week onboarding",
            features: ["Broad compliance checklists", "IT admin console"],
            strengths: ["Established vendor relationships"],
            weaknesses: ["Slow implementation", "Over-engineered for lean teams"],
            pricing: "$1,500+/mo enterprise tiers",
            targetCustomer: target,
            overlap: 55,
            threatLevel: "medium" as const,
            differentiationOpportunities: [
              `Purpose-built wedge for ${target}`,
              "Lightweight pilot without IT overhaul",
            ],
            dataStatus: "synthetic" as const,
          },
        ]
      : project.competitors;

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    stage: project.stage === "idea" ? "research" : project.stage,
    market: populatedMarket,
    customer: populatedCustomer,
    competitors: populatedCompetitors,
    analysisContext: project.analysisContext && externallyDiscoveredEvidence.length
      ? { ...project.analysisContext, externallyDiscoveredEvidence: [...(project.analysisContext.externallyDiscoveredEvidence || []), ...externallyDiscoveredEvidence] }
      : project.analysisContext,
    sources: [...result.sources, ...project.sources],
    claims: [...result.claims, ...project.claims],
    evidence: [...result.evidence, ...project.evidence],
    timeline: [
      {
        id: `tl-research-${Date.now()}`,
        projectId,
        timestamp: result.timestamp,
        label: result.isSynthetic
          ? "Synthetic research synthesized"
          : result.requiresUserSources
            ? "Verified research check: user sources required"
            : "Public research retrieved",
        detail: result.requiresUserSources
          ? (result.guidanceMessage || "Verified evidence requires linking user-provided sources.")
          : `${result.providerName}: ${result.claims[0]?.text || "Market intelligence updated."}`,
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
  const kind = payload.evidenceKind ?? "customer_statement";
  if (kind === "external_research" && !payload.sourceUrl) throw new Error("External research requires a source URL.");
  const status = payload.status === "contradictory" ? "contradictory" : "user_supplied";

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
    status,
    kind,
    provenance: resolveEvidenceProvenance({ status, kind }, { type: payload.sourceType, status, kind }),
    note: "Evidence recorded directly via evidence ledger.",
  };

  const newClaim: Claim = {
    id: claimId,
    projectId,
    text: payload.claimText,
    assumptionType: payload.dimension,
    confidence: 60,
    status,
    evidenceIds: [evidenceId],
  };

  const newEvidence: Evidence = {
    id: evidenceId,
    projectId,
    claimId,
    summary: payload.summary,
    sourceId,
    status,
    kind,
    provenance: resolveEvidenceProvenance({ status, kind }, { type: payload.sourceType, status, kind }),
    strength: payload.strength,
    dimension: payload.dimension,
    capturedAt: new Date().toISOString(),
  };

  let hypotheses = project.hypotheses ?? [];
  if (payload.hypothesisId) {
    hypotheses = hypotheses.map((h) => {
      if (h.id !== payload.hypothesisId) return h;
      const isSupport = payload.relationship === "supports" && status !== "contradictory";
      const isContradict = payload.relationship === "contradicts" || status === "contradictory";
      return {
        ...h,
        supportingEvidenceIds: isSupport ? [...new Set([...h.supportingEvidenceIds, evidenceId])] : h.supportingEvidenceIds,
        contradictingEvidenceIds: isContradict ? [...new Set([...h.contradictingEvidenceIds, evidenceId])] : h.contradictingEvidenceIds,
        status: isContradict ? ("contradicted" as const) : h.status,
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

function ensureBaselineBranch(project: BusinessProject): BusinessProject {
  const hasBaseline = project.branches.some((b) => b.status === "baseline" || b.pivotType === "baseline");
  if (hasBaseline) return project;

  const baselineBranch: Branch = {
    id: `branch-baseline-${project.id}`,
    projectId: project.id,
    name: project.name ? `${project.name} (Baseline)` : "Baseline Direction",
    reason: "Initial project direction snapshot captured before pivot exploration.",
    pivotType: "baseline",
    assumptionsChanged: [],
    changedTargetCustomer: project.targetCustomer,
    changedValueProposition: project.originalIdea,
    unresolvedQuestion: project.currentHypothesis?.unresolvedQuestion,
    verdict: project.decision,
    status: "baseline",
    confidence: project.confidence,
    createdAt: new Date().toISOString(),
  };

  return {
    ...project,
    branches: [baselineBranch, ...project.branches],
  };
}

function maybeGenerateLowScorePivotBranches(project: BusinessProject, signalSource: string): BusinessProject {
  const isLowScore =
    project.confidence < 45 ||
    project.decision === "pivot" ||
    (project.decision === "test_demand" && signalSource === "experiment_failure");
  const hasSuggested = project.branches.some((b) => b.status === "suggested");

  if (!isLowScore || hasSuggested) return project;

  const withBaseline = ensureBaselineBranch(project);
  const parentBranch =
    withBaseline.branches.find((b) => b.status === "active" || b.status === "promoted") ??
    withBaseline.branches.find((b) => b.status === "baseline" || b.pivotType === "baseline") ??
    withBaseline.branches[0];
  const parentBranchId = parentBranch?.id;
  const now = new Date().toISOString();
  const baseTs = Date.now();

  const topObjection =
    withBaseline.replyInsights.find((r) => r.label === "price_concern" || r.label === "timing_concern" || r.label === "wrong_person" || r.label === "objection")?.label ??
    "weak conversion";

  const candidates: Branch[] = [
    {
      id: `branch-sug-icp-${baseTs}`,
      projectId: withBaseline.id,
      parentBranchId,
      name: "Narrower ICP: High-Urgency Sub-Segment",
      reason: `Sharpen buyer role within ${withBaseline.targetCustomer} to overcome ${topObjection}.`,
      pivotType: "narrower_icp",
      assumptionsChanged: ["Target customer", "Urgency trigger"],
      changedTargetCustomer: `Urgent-need buyers within ${withBaseline.targetCustomer}`,
      changedValueProposition: withBaseline.originalIdea,
      unresolvedQuestion: "Does a narrower sub-segment with acute urgency convert at >2x the baseline rate?",
      intendedExperiment: "Run a 15-prospect targeted outreach batch to this narrower buyer role.",
      verdict: "test_demand",
      status: "suggested",
      confidence: Math.max(20, withBaseline.confidence),
      createdAt: now,
    },
    {
      id: `branch-sug-vp-${baseTs + 1}`,
      projectId: withBaseline.id,
      parentBranchId,
      name: "Reframed Value Prop: Direct ROI & Pain Relief",
      reason: `Reframe offer around immediate payback to address ${topObjection}.`,
      pivotType: "value_proposition",
      assumptionsChanged: ["Value proposition", "ROI framing"],
      changedTargetCustomer: withBaseline.targetCustomer,
      changedValueProposition: `Fast-payback, low-setup solution for ${withBaseline.targetCustomer}`,
      unresolvedQuestion: "Will reframing around immediate time and cost savings overcome buyer hesitation?",
      intendedExperiment: "Test updated landing page headline and value proposition with 50 targeted visitors.",
      verdict: "test_demand",
      status: "suggested",
      confidence: Math.max(20, withBaseline.confidence),
      createdAt: now,
    },
    {
      id: `branch-sug-wedge-${baseTs + 2}`,
      projectId: withBaseline.id,
      parentBranchId,
      name: "Lower-Friction Wedge Offer",
      reason: "Lower commitment barrier with a lightweight diagnostic or concierge pilot.",
      pivotType: "channel_wedge",
      assumptionsChanged: ["Offer wedge", "Acquisition channel"],
      changedTargetCustomer: withBaseline.targetCustomer,
      changedValueProposition: `Zero-integration diagnostic pilot for ${withBaseline.targetCustomer}`,
      unresolvedQuestion: "Will prospects commit to a lightweight diagnostic wedge before a full product?",
      intendedExperiment: "Offer a 48-hour concierge audit to 10 target buyers and measure booked calls.",
      verdict: "test_demand",
      status: "suggested",
      confidence: Math.max(20, withBaseline.confidence),
      createdAt: now,
    },
  ];

  const hasContradictionOrWrongPerson =
    withBaseline.replyInsights.some((r) => r.label === "wrong_person") ||
    withBaseline.evidence.some((e) => e.status === "contradictory");

  if (hasContradictionOrWrongPerson) {
    candidates.push({
      id: `branch-sug-adj-${baseTs + 3}`,
      projectId: withBaseline.id,
      parentBranchId,
      name: "Adjacent Segment Pivot",
      reason: "Contradictory signals suggest an adjacent buyer persona feels this pain more acutely.",
      pivotType: "adjacent_segment",
      assumptionsChanged: ["Adjacent vertical", "Buyer persona"],
      changedTargetCustomer: `Operations & Finance Leads adjacent to ${withBaseline.targetCustomer}`,
      changedValueProposition: withBaseline.originalIdea,
      unresolvedQuestion: "Do adjacent-segment buyers have higher willingness to pay and fewer blockers?",
      intendedExperiment: "Run 10 discovery interviews with adjacent-segment operators.",
      verdict: "test_demand",
      status: "suggested",
      confidence: Math.max(20, withBaseline.confidence),
      createdAt: now,
    });
  }

  return {
    ...withBaseline,
    branches: [...withBaseline.branches, ...candidates],
    timeline: [
      {
        id: `tl-pivot-suggest-${baseTs}`,
        projectId: withBaseline.id,
        timestamp: now,
        label: "Pivot branches suggested",
        detail: `Generated ${candidates.length} candidate pivot directions after low-score signal (${signalSource}).`,
        type: "branch",
      },
      ...withBaseline.timeline,
    ],
  };
}

function activateBranchOnProject(project: BusinessProject, branchId: string): BusinessProject {
  const withBaseline = ensureBaselineBranch(project);
  const selected = withBaseline.branches.find((b) => b.id === branchId);
  if (!selected) throw new Error("Branch not found.");

  const now = new Date().toISOString();
  const ts = Date.now();

  const branches = withBaseline.branches.map((b) => {
    if (b.id === branchId) {
      return { ...b, status: "active" as const };
    }
    if (b.status === "active" || b.status === "promoted") {
      return { ...b, status: "paused" as const };
    }
    return b;
  });

  const nextTargetCustomer = selected.changedTargetCustomer?.trim() || withBaseline.targetCustomer;
  const nextOriginalIdea = selected.changedValueProposition?.trim() || withBaseline.originalIdea;
  const nextSubjectDescription = selected.changedValueProposition?.trim() || withBaseline.analysisContext?.subjectDescription || nextOriginalIdea;

  const existingIcpObj: IcpProfile =
    typeof withBaseline.icp === "object" && withBaseline.icp !== null
      ? withBaseline.icp
      : {
          industries: [],
          companySize: "10-200 employees",
          geography: withBaseline.analysisContext?.geography || "US",
          revenueRange: "$1M-$50M",
          technologySignals: [],
          triggerSignals: [],
          likelyPain: nextOriginalIdea,
          buyerRole: nextTargetCustomer,
        };

  const updatedIcp: IcpProfile = {
    ...existingIcpObj,
    buyerRole: nextTargetCustomer,
    likelyPain: selected.reason || nextOriginalIdea,
    triggerSignals: selected.assumptionsChanged.length > 0 ? selected.assumptionsChanged : existingIcpObj.triggerSignals,
  };

  const newExpId = `exp-branch-${ts}`;
  const newHypothesisId = `hyp-branch-${ts}`;
  const newHypothesis: BusinessHypothesis = {
    id: newHypothesisId,
    projectId: withBaseline.id,
    category: "positioning",
    statement: `${nextTargetCustomer} will commit to ${nextOriginalIdea}`,
    targetCustomer: nextTargetCustomer,
    status: "untested",
    confidence: 35,
    supportingEvidenceIds: [],
    contradictingEvidenceIds: [],
    relatedExperimentIds: [newExpId],
    unresolvedQuestion: selected.unresolvedQuestion?.trim() || "Will the new target segment commit to this reframed direction?",
    riskiest: true,
    createdAt: now,
    updatedAt: now,
  };

  const recommendedExperiment: Experiment = {
    id: newExpId,
    projectId: withBaseline.id,
    hypothesisId: newHypothesisId,
    type: "outreach",
    status: "recommended",
    hypothesis: newHypothesis.statement,
    method: selected.intendedExperiment?.trim() || "Targeted buyer outreach & landing page validation",
    audience: nextTargetCustomer,
    expectedOutcome: "At least 15% positive buyer commitment",
    startDate: now.slice(0, 10),
    metrics: [
      {
        label: "Positive commitment rate",
        target: "15%",
        current: "0%",
        state: "unknown",
      },
    ],
    evidenceGenerated: [],
    decisionRule: {
      successThreshold: 15,
      failureThreshold: 5,
      minimumSampleSize: 20,
      unit: "percent",
    },
  };

  const hypotheses = [
    newHypothesis,
    ...withBaseline.hypotheses.map((h) => ({ ...h, riskiest: false })),
  ];

  const existingLandingPages = withBaseline.landingPages ?? [];
  const targetPageIndex = existingLandingPages.findIndex((p) => p.state === "draft" || p.state === "published_mock" || p.state === "published");
  const updatedLandingPages: ValidationLandingPage[] =
    targetPageIndex >= 0
      ? existingLandingPages.map((page, idx) =>
          idx === targetPageIndex
            ? {
                ...page,
                hypothesisId: newHypothesisId,
                hypothesis: newHypothesis.statement,
                audience: nextTargetCustomer,
                headline: selected.name,
                subheadline: selected.reason,
                valueProposition: nextOriginalIdea,
              }
            : page
        )
      : [
          {
            id: `lp-branch-${ts}`,
            projectId: withBaseline.id,
            slug: `${withBaseline.id}-${ts}`,
            hypothesisId: newHypothesisId,
            hypothesis: newHypothesis.statement,
            audience: nextTargetCustomer,
            headline: selected.name,
            subheadline: selected.reason,
            valueProposition: nextOriginalIdea,
            cta: "Request pilot",
            trustElements: ["Early-access pilot"],
            pricingSignal: "",
            state: "draft",
            visitorCount: 0,
            ctaClickCount: 0,
            signupCount: 0,
          },
          ...existingLandingPages,
        ];

  return updateProjectWithVerdict({
    ...withBaseline,
    targetCustomer: nextTargetCustomer,
    originalIdea: nextOriginalIdea,
    analysisContext: withBaseline.analysisContext
      ? { ...withBaseline.analysisContext, subjectDescription: nextSubjectDescription }
      : {
          subjectType: "IDEA",
          primaryGoal: "VALIDATE_DEMAND",
          subjectDescription: nextSubjectDescription,
        },
    replySynthesis: undefined,
    icp: updatedIcp,
    branches,
    hypotheses,
    currentHypothesis: newHypothesis,
    riskiestHypothesisId: newHypothesisId,
    experiments: [recommendedExperiment, ...withBaseline.experiments],
    landingPages: updatedLandingPages,
    stage: "repositioning",
    timeline: [
      {
        id: `tl-branch-select-${ts}`,
        projectId: withBaseline.id,
        timestamp: now,
        label: "Branch selected & activated",
        detail: `Activated branch "${selected.name}" as the active testing direction.`,
        type: "branch",
      },
      ...withBaseline.timeline,
    ],
  });
}

export async function createBranch(projectId: string, payload?: CreateBranchPayload): Promise<BusinessProject> {
  await mockDelay(200);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  const isUnspecifiedDraft = payload !== undefined
    && payload.assumptionsChanged.length === 0
    && !payload.changedTargetCustomer?.trim()
    && !payload.changedValueProposition?.trim();

  const branch: Branch = {
    id: `branch-${Date.now()}`,
    projectId,
    parentBranchId: payload?.parentBranchId || project.branches[0]?.id,
    name: payload?.name?.trim() || "Narrower validation branch",
    reason: payload?.reason?.trim() || "Created to test a sharper customer, pain, or positioning assumption before build.",
    pivotType: payload?.pivotType || (payload?.activateImmediately ? "custom" : undefined),
    assumptionsChanged: payload?.assumptionsChanged ?? ["Target customer", "Positioning"],
    changedTargetCustomer: payload?.changedTargetCustomer?.trim(),
    changedValueProposition: payload?.changedValueProposition?.trim(),
    unresolvedQuestion: payload?.unresolvedQuestion?.trim(),
    intendedExperiment: payload?.intendedExperiment?.trim(),
    verdict: "test_demand",
    status: isUnspecifiedDraft ? "paused" : "testing",
    confidence: isUnspecifiedDraft ? 0 : Math.min(85, project.confidence + 5),
    createdAt: new Date().toISOString(),
  };

  if (payload?.activateImmediately) {
    const withBaseline = ensureBaselineBranch(project);
    const withBranch: BusinessProject = {
      ...withBaseline,
      branches: [...withBaseline.branches, branch],
    };
    const activated = activateBranchOnProject(withBranch, branch.id);
    projects = projects.map((item) => (item.id === projectId ? activated : item));
    return clone(activated);
  }

  const withBranch: BusinessProject = {
    ...project,
    branches: [...project.branches, branch],
    stage: isUnspecifiedDraft ? project.stage : "repositioning",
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
  };
  const updated = isUnspecifiedDraft
    ? { ...withBranch, updatedAt: new Date().toISOString() }
    : updateProjectWithVerdict(withBranch);

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function selectBranch(projectId: string, branchId: string): Promise<BusinessProject> {
  await mockDelay(200);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updated = activateBranchOnProject(project, branchId);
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

  const target = project.branches.find((branch) => branch.id === branchId);
  if (!target) throw new Error("Branch not found.");
  if (target.status === "promoted" || target.supportingExperimentId || target.supportingEvidenceId) {
    throw new Error("A promoted branch is historical and cannot be edited; create a new branch.");
  }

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
  status: "active" | "testing" | "rejected" | "paused"
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const targetBranch = project.branches.find((b) => b.id === branchId);
  if (!targetBranch) throw new Error("Branch not found.");
  if (!["active", "testing", "rejected", "paused"].includes(status)) {
    throw new Error("Invalid branch status; use promotion with linked experiment evidence.");
  }
  if (targetBranch.status === "promoted" || targetBranch.supportingExperimentId || targetBranch.supportingEvidenceId) {
    throw new Error("A promoted branch cannot change status.");
  }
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

export async function promoteBranch(projectId: string, branchId: string, payload: PromoteBranchPayload): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const branch = project.branches.find((b) => b.id === branchId);
  if (!branch) throw new Error("Branch not found.");
  if (branch.status === "promoted" || branch.supportingExperimentId || branch.supportingEvidenceId) {
    throw new Error("A previously promoted branch cannot be promoted again; create a new branch.");
  }
  const experiment = project.experiments.find((item) => item.id === payload.experimentId && item.projectId === projectId);
  const evidence = project.evidence.find((item) => item.id === payload.evidenceId && item.projectId === projectId);
  if (!experiment || experiment.status !== "complete" || !experiment.actualOutcome?.trim()
      || !experiment.evidenceGenerated.includes(payload.evidenceId) || !evidence
      || !["customer_statement", "observed_behavior", "committed_value"].includes(evidence.kind ?? "")
      || !["user_supplied", "contradictory", "verified"].includes(evidence.status)) {
    throw new Error("Branch promotion requires recorded evidence linked to a completed experiment.");
  }

  const branches = project.branches.map((b) => ({
    ...b,
    supportingExperimentId: b.id === branchId ? experiment.id : b.supportingExperimentId,
    supportingEvidenceId: b.id === branchId ? evidence.id : b.supportingEvidenceId,
    status: b.id === branchId ? ("promoted" as const) : b.status === "promoted" ? ("paused" as const) : b.status,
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

export async function createCampaign(
  projectId: string,
  payload?: CreateCampaignPayload
): Promise<BusinessProject> {
  await mockDelay(180);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const resolvedAudience = resolveAudienceLabel(project) || "relevant buyers";
  const newCampaign: Campaign = {
    id: `camp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    projectId,
    name: payload?.name?.trim() || `${project.name} · Initial Outreach`,
    target: payload?.target?.trim() || resolvedAudience,
    painHypothesis:
      payload?.painHypothesis?.trim() ||
      project.icp?.likelyPain ||
      project.currentHypothesis.statement,
    valueProposition:
      payload?.valueProp?.trim() ||
      project.currentHypothesis.statement ||
      project.originalIdea,
    ask:
      payload?.ask?.trim() ||
      "10-minute feedback conversation on your current workflow",
    tone: payload?.tone === "direct" || payload?.tone === "curious" ? payload.tone : "operator",
    batchSize: 10,
    exclusions: [],
    status: "draft",
    readyProspectIds: [],
    needsReviewProspectIds: [],
    rejectedProspectIds: [],
  };

  const updated = updateProjectWithVerdict({
    ...project,
    campaigns: [newCampaign, ...project.campaigns],
    timeline: [
      {
        id: `tl-camp-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Outreach campaign created",
        detail: `Created campaign "${newCampaign.name}".`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function draftOutreachMessage(
  projectId: string,
  prospectId: string,
  payload?: DraftOutreachMessagePayload
): Promise<DraftOutreachMessageResponse> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  const prospect = project.prospects.find((item) => item.id === prospectId);
  if (!prospect) throw new Error("Prospect not found.");

  const campaign = payload?.campaignId
    ? project.campaigns.find((item) => item.id === payload.campaignId)
    : project.campaigns[0];
  const tone = payload?.tone || (campaign?.tone as "direct" | "consultative" | "curious" | undefined) || "consultative";
  const buyerLabel =
    prospect.contacts?.[0]?.name ||
    (prospect.suggestedBuyer && !isGenericAudience(prospect.suggestedBuyer) ? prospect.suggestedBuyer : null) ||
    "there";
  const industrySegment =
    prospect.industry && !isGenericAudience(prospect.industry) && prospect.industry.toLowerCase() !== "general"
      ? `${prospect.industry} teams`
      : resolveAudienceLabel(project) || "your team";
  const painFocus =
    prospect.probablePain ||
    campaign?.painHypothesis ||
    project.icp?.likelyPain ||
    project.currentHypothesis.statement;
  const askLine =
    campaign?.ask || "a brief 10-minute feedback conversation on how you handle this today";

  if (tone === "direct") {
    return {
      subject: `${project.name} for ${prospect.company}`,
      body: `Hi ${buyerLabel},\n\nWe're helping ${industrySegment} address ${painFocus}.\n\nOpen to ${askLine}?`,
    };
  }
  if (tone === "curious") {
    return {
      subject: `Quick question about ${prospect.company}`,
      body: `Hi ${buyerLabel},\n\nI noticed ${prospect.company} is navigating ${painFocus}. How are you approaching this right now?\n\nWould you be up for ${askLine}?`,
    };
  }
  return {
    subject: `Exploring ${project.name} with ${prospect.company}`,
    body: `Hi ${buyerLabel},\n\nWe are working with ${industrySegment} to solve ${painFocus}.\n\nWould you be open to ${askLine} at ${prospect.company}?`,
  };
}

export async function createProspect(
  projectId: string,
  payload: CreateProspectPayload
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const name = payload.name.trim();
  const company = payload.company.trim();
  const role = payload.role.trim();
  if (!name || !company || !role) {
    throw new Error("Prospect name, company, and role are required.");
  }

  const normalizedEmail = payload.email?.trim().toLowerCase() || undefined;
  const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const newProspect: Prospect = {
    id: `pros-${suffix}`,
    projectId,
    company,
    website: "",
    industry: project.icp?.industries[0] || "B2B",
    location: project.icp?.geography || "Remote",
    employeeCount: project.icp?.companySize || "10-50",
    fitScore: 85,
    reasonForFit: "Manually added target prospect",
    probablePain: project.icp?.likelyPain || project.currentHypothesis.statement,
    suggestedBuyer: role,
    channel: "Direct Outreach",
    recipientEmail: normalizedEmail ?? null,
    contacts: [
      {
        id: `cnt-${suffix}`,
        name,
        role,
        confidence: "high",
      },
    ],
    state: normalizedEmail && payload.markEmailVerified !== false ? "approved" : "qualified",
    verificationState:
      normalizedEmail && payload.markEmailVerified !== false ? "verified" : "needs_review",
  };

  const updated = updateProjectWithVerdict({
    ...project,
    prospects: [newProspect, ...project.prospects],
    timeline: [
      {
        id: `tl-prospect-add-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Added prospect (${company})`,
        detail: `Added ${name} (${role}) at ${company}.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function discoverProspects(projectId: string): Promise<BusinessProject> {
  await mockDelay(220);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const existingCompanies = new Set(project.prospects.map((p) => p.company.toLowerCase()));
  const buyerRole = project.icp?.buyerRole || project.targetCustomer || "Operations Lead";
  const industry = project.icp?.industries[0] || "Software";
  const location = project.icp?.geography || "North America";
  const companySize = project.icp?.companySize || "10-50";
  const likelyPain = project.icp?.likelyPain || project.currentHypothesis.statement;

  const candidates = [
    { company: "Northstar Logistics", website: "https://northstarlogistics.example.com", contact: "Elena Vance" },
    { company: "Vanguard Health Ops", website: "https://vanguardhealth.example.com", contact: "Marcus Chen" },
    { company: "Summit Ridge Systems", website: "https://summitridge.example.com", contact: "Priya Patel" },
  ];

  const discovered: Prospect[] = [];
  for (const item of candidates) {
    if (existingCompanies.has(item.company.toLowerCase())) continue;
    const suffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    discovered.push({
      id: `pros-disc-${suffix}`,
      projectId,
      company: item.company,
      website: item.website,
      industry,
      location,
      employeeCount: companySize,
      fitScore: 82,
      reasonForFit: `Matches ICP criteria (${industry}, ${companySize})`,
      probablePain: likelyPain,
      suggestedBuyer: buyerRole,
      channel: "ICP Discovery",
      recipientEmail: null,
      contacts: [
        {
          id: `cnt-disc-${suffix}`,
          name: item.contact,
          role: buyerRole,
          confidence: "medium",
        },
      ],
      state: "discovered",
      verificationState: "needs_review",
    });
  }

  const updated = updateProjectWithVerdict({
    ...project,
    prospects: [...discovered, ...project.prospects],
    timeline: [
      {
        id: `tl-prospect-disc-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Discovered ${discovered.length} ICP prospects`,
        detail: `Matched ${discovered.length} candidate accounts against ICP criteria.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateProspectState(
  projectId: string,
  prospectId: string,
  state: ProspectState,
  verificationState?: "synthetic" | "needs_review" | "verified" | "failed",
  recipientEmail?: string
): Promise<BusinessProject> {
  await mockDelay(160);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const prospects = project.prospects.map((p) => {
    if (p.id !== prospectId) return p;
    const normalizedEmail = recipientEmail?.trim().toLowerCase();
    if (verificationState === "verified" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail ?? p.recipientEmail ?? "")) {
      throw new Error("A valid recipient email is required before verification.");
    }
    return {
      ...p,
      state,
      verificationState: verificationState ?? (normalizedEmail !== undefined && normalizedEmail !== p.recipientEmail ? "needs_review" : p.verificationState),
      recipientEmail: normalizedEmail ?? p.recipientEmail,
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

  let campaigns = project.campaigns;
  let resolvedCampaignId = payload.campaignId?.trim() || undefined;
  if (!resolvedCampaignId) {
    const active = campaigns.find((c) => ["draft", "ready", "paused"].includes(c.status));
    if (active) {
      resolvedCampaignId = active.id;
    } else {
      const createdCampaign: Campaign = {
        id: `camp-${Date.now().toString(36)}`,
        projectId,
        name: `${project.name} · Initial Outreach`,
        target: resolveAudienceLabel(project) || "relevant buyers",
        painHypothesis: project.icp?.likelyPain || project.currentHypothesis.statement,
        valueProposition: project.currentHypothesis.statement || project.originalIdea,
        ask: "10-minute feedback conversation",
        tone: "operator",
        batchSize: 10,
        exclusions: [],
        status: "draft",
        readyProspectIds: [],
        needsReviewProspectIds: [],
        rejectedProspectIds: [],
      };
      campaigns = [createdCampaign, ...campaigns];
      resolvedCampaignId = createdCampaign.id;
    }
  }

  const messageId = payload.id || `msg-${Date.now()}`;
  const newMessage: OutreachMessage = {
    id: messageId,
    projectId,
    prospectId: payload.prospectId,
    campaignId: resolvedCampaignId,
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

  const synchronizedCampaigns = syncCampaignsForMessages(campaigns, outreachMessages);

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

  if (subscription.tier === "free" || subscription.tier === "builder") {
    throw new Error("Sending outreach emails requires a Pro plan or higher.");
  }
  deductCredits(1);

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

  let campaign: Campaign | undefined = project.campaigns.find((c) => c.id === campaignId);
  const updatedCampaigns = [...project.campaigns];
  if (!campaign) {
    campaign = {
      id: campaignId,
      projectId,
      name: "Customer Outreach",
      target: project.targetCustomer,
      painHypothesis: project.originalIdea,
      valueProposition: project.originalIdea,
      ask: "Customer Interview",
      tone: "curious",
      batchSize: 20,
      exclusions: [],
      status: "approved",
      readyProspectIds: [],
      needsReviewProspectIds: [],
      rejectedProspectIds: [],
    };
    updatedCampaigns.push(campaign);
  }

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

    const parsed = parseInboundReply(reply.quote || reply.label.replaceAll("_", " "), {
      prospectId: reply.prospectId,
      simulated: reply.simulated,
      overrideLabel: reply.label,
    });
    const isNegative = reply.label === "negative" || reply.label === "wrong_person" || reply.label === "objection" || (reply.label === "price_concern" && parsed.sentimentPolarity === "negative");
    const dimension = parsed.dimension;
    const provenance = reply.provenance ?? parsed.provenance;
    const sentimentScore = reply.sentimentScore ?? parsed.sentimentScore;
    const objectionTags = reply.objectionTags ?? parsed.objectionTags;
    const status = isNegative ? "contradictory" : provenance === "desk_research" ? "synthetic" : "verified";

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
      status,
      kind: parsed.evidenceKind,
      provenance,
      sentimentScore,
      objectionTags,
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
      confidence: provenance === "real_observed" ? 78 : 65,
      status,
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
      status,
      kind: parsed.evidenceKind,
      provenance,
      sentimentScore,
      objectionTags,
      strength: parsed.strength,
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
    campaigns: updatedCampaigns,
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

export async function synthesizeReplies(projectId: string): Promise<BusinessProject> {
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found");
  const count = project.sources.filter((source) => source.type === "outreach_reply").length;
  if (!count) throw new Error("No prospect replies to synthesize");
  const withSynthesis = updateProjectWithVerdict({ ...project, replySynthesis: {
    summary: `${count} prospect replies recorded. Review the quotes and labels before changing the idea.`,
    ideaAdjustment: "Test the most common objection with the next prospect batch.",
    replyCount: count,
  } });
  const updated = maybeGenerateLowScorePivotBranches(withSynthesis, "outreach_synthesis");
  projects = projects.map((item) => item.id === projectId ? updated : item);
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
    hypothesisId: payload.hypothesisId,
    type: payload.type,
    status: payload.status ?? "draft",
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
    decisionRule:
      payload.successThreshold !== undefined &&
      payload.failureThreshold !== undefined &&
      payload.minimumSampleSize !== undefined
        ? {
            successThreshold: payload.successThreshold,
            failureThreshold: payload.failureThreshold,
            minimumSampleSize: payload.minimumSampleSize,
            unit: payload.metricUnit ?? "count",
          }
        : undefined,
  };

  const hypotheses = payload.hypothesisId
    ? project.hypotheses.map((hypothesis) =>
        hypothesis.id === payload.hypothesisId && !hypothesis.relatedExperimentIds.includes(expId)
          ? { ...hypothesis, relatedExperimentIds: [...hypothesis.relatedExperimentIds, expId] }
          : hypothesis,
      )
    : project.hypotheses;
  const currentHypothesis = hypotheses.find((hypothesis) => hypothesis.id === project.currentHypothesis.id) ?? project.currentHypothesis;

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    hypotheses,
    currentHypothesis,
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
  if (targetExp.status !== "draft" && targetExp.status !== "recommended") throw new Error("Experiment rules are locked after the test starts.");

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
      decisionRule:
        updates.successThreshold !== undefined ||
        updates.failureThreshold !== undefined ||
        updates.minimumSampleSize !== undefined ||
        updates.metricUnit !== undefined
          ? {
              successThreshold: updates.successThreshold ?? e.decisionRule?.successThreshold ?? 1,
              failureThreshold: updates.failureThreshold ?? e.decisionRule?.failureThreshold ?? 0,
              minimumSampleSize: updates.minimumSampleSize ?? e.decisionRule?.minimumSampleSize ?? 1,
              unit: updates.metricUnit ?? e.decisionRule?.unit ?? "count",
            }
          : e.decisionRule,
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
  if (status === "running" && !targetExp.decisionRule) throw new Error("Set success and failure thresholds before starting the experiment.");
  if (status === "complete") throw new Error("Record the completed result with its source and evidence.");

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
  const resultOutcome = classifyExperimentResult(exp.decisionRule, payload.observedValue, payload.observedSampleSize) ?? "inconclusive";
  const resultEvidenceKind = payload.resultEvidenceKind ?? "customer_statement";
  const decision: DecisionState = resultOutcome === "failure" ? "pivot" : resultOutcome === "success" &&
    (resultEvidenceKind === "observed_behavior" || resultEvidenceKind === "committed_value") && payload.sourceUrl
      ? "build" : "test_demand";
  const decisionReason = exp.decisionRule
    ? `${payload.observedValue ?? "No measured value"} ${exp.metrics[0]?.label || "actions"} from ${payload.observedSampleSize ?? "unknown"} buyers; success ≥${exp.decisionRule.successThreshold}, failure ≤${exp.decisionRule.failureThreshold}, minimum ${exp.decisionRule.minimumSampleSize}. Outcome: ${resultOutcome || "inconclusive"}. Evidence: ${resultEvidenceKind}${payload.sourceUrl ? " (source linked)" : " (no source link)"}.`
    : "No predeclared rule exists for this legacy test; test more before deciding.";

  const newSource: Source = {
    id: generatedSourceId,
    projectId,
    title: `Result Log: ${exp.type.toUpperCase()} Experiment`,
    type: exp.type === "outreach" ? "outreach_reply" : "analytics_event",
    publisher: "Anlyzr Experiment Suite",
    url: payload.sourceUrl,
    capturedAt: new Date().toISOString(),
    status: "user_supplied",
    note: `${payload.interpretation} Recorded by a user; this is not independently verified proof.`,
    kind: resultEvidenceKind,
  };

  const claimText = payload.generatedClaimText || `Experiment "${exp.hypothesis}" yielded outcome: ${payload.actualOutcome}`;
  const newClaim: Claim = {
    id: generatedClaimId,
    projectId,
    text: claimText,
    assumptionType: dimension,
    confidence: 80,
    status: "user_supplied",
    evidenceIds: [generatedEvidenceId],
  };

  const newEvidence: Evidence = {
    id: generatedEvidenceId,
    projectId,
    claimId: generatedClaimId,
    summary: `Outcome: ${payload.actualOutcome}. ${payload.interpretation}`,
    sourceId: generatedSourceId,
    status: "user_supplied",
    strength: payload.evidenceStrength || "strong",
    dimension,
    capturedAt: new Date().toISOString(),
    kind: resultEvidenceKind,
  };

  const updatedExperiments = project.experiments.map((e) =>
    e.id === experimentId
      ? {
          ...e,
          status: payload.status,
          actualOutcome: payload.actualOutcome,
          interpretation: payload.interpretation,
          evidenceGenerated: [...e.evidenceGenerated, generatedEvidenceId],
          observedValue: payload.observedValue,
          observedSampleSize: payload.observedSampleSize,
          resultOutcome,
          decision,
          decisionReason,
          resultEvidenceKind,
        }
      : e
  );

  const updated = updateProjectWithVerdict({
    ...project,
    experiments: updatedExperiments,
    hypotheses: project.hypotheses.map((hypothesis) => hypothesis.id === exp.hypothesisId ? {
      ...hypothesis,
      supportingEvidenceIds: resultOutcome === "failure" ? hypothesis.supportingEvidenceIds : [...hypothesis.supportingEvidenceIds, generatedEvidenceId],
      contradictingEvidenceIds: resultOutcome === "failure" ? [...hypothesis.contradictingEvidenceIds, generatedEvidenceId] : hypothesis.contradictingEvidenceIds,
    } : hypothesis),
    currentHypothesis: project.currentHypothesis.id === exp.hypothesisId ? {
      ...project.currentHypothesis,
      supportingEvidenceIds: resultOutcome === "failure" ? project.currentHypothesis.supportingEvidenceIds : [...project.currentHypothesis.supportingEvidenceIds, generatedEvidenceId],
      contradictingEvidenceIds: resultOutcome === "failure" ? [...project.currentHypothesis.contradictingEvidenceIds, generatedEvidenceId] : project.currentHypothesis.contradictingEvidenceIds,
    } : project.currentHypothesis,
    sources: [newSource, ...project.sources],
    claims: [newClaim, ...project.claims],
    evidence: [newEvidence, ...project.evidence],
    timeline: [
      {
        id: `tl-exp-res-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Experiment result recorded (${exp.type})`,
        detail: `Measured outcome: "${payload.actualOutcome}"; source status: founder supplied.`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  const withPivots = maybeGenerateLowScorePivotBranches(
    updated,
    resultOutcome === "failure" ? "experiment_failure" : "experiment"
  );
  projects = projects.map((item) => (item.id === projectId ? withPivots : item));
  return clone(withPivots);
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

  const exists = project.landingPages.some((lp) => lp.id === pageId);
  if (!exists) {
    if (subscription.tier === "free") {
      throw new Error("Creating landing pages requires a Builder plan or higher.");
    }
    deductCredits(1);
  }
  const target = resolveAudienceLabel(project);
  const updatedLandingPages = exists
    ? project.landingPages.map((lp) => (lp.id === pageId ? { ...lp, ...updates } : lp))
    : [
        ...project.landingPages,
        {
          id: pageId,
          projectId,
          slug: `${project.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}-test`,
          hypothesis: project.currentHypothesis.statement,
          audience: target,
          headline: `Validate ${project.name}: Painless workflow for ${target}`,
          subheadline: `Designed for ${target}. ${project.currentHypothesis.statement}`,
          valueProposition: "Eliminate manual overhead. Fast setup. Proven ROI for early adopters.",
          valuePropBullets: [
            "Instant setup without code",
            "Automated evidence tracking",
            "Direct customer feedback loop",
          ],
          cta: "Join waitlist",
          trustElements: ["SOC2 Type II security", "Zero spam guarantee", "Priority founder pricing"],
          pricingSignal: "Free during validation beta",
          state: "draft",
          visitorCount: 0,
          signupCount: 0,
          ...updates,
        } as ValidationLandingPage,
      ];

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

  if (subscription.tier === "free") {
    throw new Error("Publishing landing pages requires a Builder plan or higher.");
  }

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

export async function unpublishLandingPage(projectId: string, pageId: string): Promise<BusinessProject> {
  await mockDelay(150);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updatedLandingPages = project.landingPages.map((p) =>
    p.id === pageId
      ? {
          ...p,
          state: "draft" as const,
        }
      : p
  );

  const updated = updateProjectWithVerdict({
    ...project,
    landingPages: updatedLandingPages,
    timeline: [
      {
        id: `tl-lp-unpublish-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Landing page unpublished",
        detail: "Reverted validation landing page to draft state.",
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

  const withPivots = maybeGenerateLowScorePivotBranches(updated, "landing_page");
  projects = projects.map((item) => (item.id === projectId ? withPivots : item));
  return clone(withPivots);
}

function isPubliclyPublishedPage(lp: ValidationLandingPage): boolean {
  return lp.state === "published" || lp.state === "published_mock";
}

export async function getPublicPageBySlug(slug: string): Promise<PublicValidationPageDto | null> {
  await mockDelay(80);
  const matchedProject = projects.find((p) =>
    p.landingPages.some((lp) => (lp.slug === slug || lp.id === slug) && isPubliclyPublishedPage(lp))
  );
  if (!matchedProject) return null;
  const matchedPage = matchedProject.landingPages.find(
    (lp) => (lp.slug === slug || lp.id === slug) && isPubliclyPublishedPage(lp)
  );
  if (!matchedPage) return null;

  return {
    page: clone(matchedPage),
    projectName: matchedProject.name,
    targetCustomer: matchedProject.targetCustomer,
    category: matchedProject.validationRoute.category,
    synthetic: matchedProject.synthetic,
  };
}

export async function recordPublicPageviewBySlug(slug: string): Promise<void> {
  const matchedProject = projects.find((p) =>
    p.landingPages.some((lp) => (lp.slug === slug || lp.id === slug) && isPubliclyPublishedPage(lp))
  );
  if (!matchedProject) return;
  const page = matchedProject.landingPages.find(
    (lp) => (lp.slug === slug || lp.id === slug) && isPubliclyPublishedPage(lp)
  );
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
  await mockDelay(160);
  const matchedProject = projects.find((p) =>
    p.landingPages.some((lp) => (lp.slug === slug || lp.id === slug) && isPubliclyPublishedPage(lp))
  );
  if (!matchedProject) throw new Error("Validation page not found (404).");
  const page = matchedProject.landingPages.find(
    (lp) => (lp.slug === slug || lp.id === slug) && isPubliclyPublishedPage(lp)
  );
  if (!page) throw new Error("Validation page not found (404).");

  const isSignup = Boolean(payload.email && payload.email.trim());

  const updatedLandingPages = matchedProject.landingPages.map((p) =>
    p.id === page.id
      ? {
          ...p,
          ctaClickCount: (p.ctaClickCount || 0) + 1,
          signupCount: isSignup ? (p.signupCount || 0) + 1 : p.signupCount || 0,
        }
      : p
  );

  const emailLabel = payload.email?.trim() || "Anonymous visitor";
  const newTimelineEvent = {
    id: `tl-pub-cta-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
    projectId: matchedProject.id,
    timestamp: new Date().toISOString(),
    label: "Public conversion recorded",
    detail: `Visitor converted on /v/${slug} (${emailLabel}) for action '${payload.action || page.cta}'.`,
    type: "experiment" as const,
  };

  let updatedSources = matchedProject.sources;
  let updatedClaims = matchedProject.claims;
  let updatedEvidence = matchedProject.evidence;

  if (isSignup) {
    const srcId = `src-pub-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const clId = `cl-pub-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const evId = `ev-pub-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;

    const newSource: Source = {
      id: srcId,
      projectId: matchedProject.id,
      title: `Landing Page Conversion: ${page.headline}`,
      type: "analytics_event",
      publisher: `Public Landing Page (/v/${slug})`,
      capturedAt: new Date().toISOString(),
      status: "verified",
      note: `Direct visitor conversion: ${emailLabel}`,
    };

    const newClaim: Claim = {
      id: clId,
      projectId: matchedProject.id,
      text: `Organic/referral visitor converted on ${page.headline} (${payload.action || page.cta})`,
      assumptionType: "demand",
      confidence: 85,
      status: "verified",
      evidenceIds: [evId],
    };

    const newEv: Evidence = {
      id: evId,
      projectId: matchedProject.id,
      claimId: clId,
      sourceId: srcId,
      dimension: "demand",
      status: "verified",
      strength: "medium",
      summary: `High-intent waitlist conversion by ${emailLabel} for '${payload.action || page.cta}'`,
      capturedAt: new Date().toISOString(),
    };

    updatedSources = [newSource, ...updatedSources];
    updatedClaims = [newClaim, ...updatedClaims];
    updatedEvidence = [newEv, ...updatedEvidence];
  }

  const updated = updateProjectWithVerdict({
    ...matchedProject,
    landingPages: updatedLandingPages,
    sources: updatedSources,
    claims: updatedClaims,
    evidence: updatedEvidence,
    timeline: [newTimelineEvent, ...matchedProject.timeline],
  });

  projects = projects.map((p) => (p.id === matchedProject.id ? updated : p));
}

function normalizeMockHost(raw: string): string {
  if (!raw) return "";
  let clean = raw.trim().toLowerCase();
  clean = clean.replace(/^[a-z]+:\/\//i, "");
  if (clean.includes("/")) clean = clean.split("/")[0];
  if (clean.includes(":")) clean = clean.split(":")[0];
  return clean.trim();
}

export async function getPublicPageByDomain(domain: string): Promise<PublicValidationPageDto | null> {
  await mockDelay(80);
  const cleanDomain = normalizeMockHost(domain);
  if (!cleanDomain) return null;

  const matchedProject = projects.find((p) =>
    p.customDomains?.some(
      (cd) =>
        normalizeMockHost(cd.domain) === cleanDomain &&
        (cd.verificationStatus === "verified" || cd.verificationStatus === "simulated")
    ) ||
    p.landingPages?.some(
      (lp) =>
        lp.customDomain &&
        normalizeMockHost(lp.customDomain.domain) === cleanDomain &&
        (lp.customDomain.verificationStatus === "verified" || lp.customDomain.verificationStatus === "simulated")
    )
  );

  if (!matchedProject) return null;

  // Find linked domain if any
  const domainObj = matchedProject.customDomains?.find(
    (cd) => normalizeMockHost(cd.domain) === cleanDomain
  );

  let matchedPage = domainObj?.landingPageId
    ? matchedProject.landingPages.find((lp) => lp.id === domainObj.landingPageId)
    : undefined;

  if (!matchedPage) {
    matchedPage = matchedProject.landingPages.find(isPubliclyPublishedPage);
  }
  if (!matchedPage || !isPubliclyPublishedPage(matchedPage)) return null;

  return {
    page: clone(matchedPage),
    projectName: matchedProject.name,
    targetCustomer: matchedProject.targetCustomer,
    category: matchedProject.validationRoute.category,
    synthetic: matchedProject.synthetic,
  };
}

export async function recordPublicPageviewByDomain(domain: string): Promise<void> {
  const cleanDomain = normalizeMockHost(domain);
  if (!cleanDomain) return;

  const matchedProject = projects.find((p) =>
    p.customDomains?.some((cd) => normalizeMockHost(cd.domain) === cleanDomain) ||
    p.landingPages?.some((lp) => lp.customDomain && normalizeMockHost(lp.customDomain.domain) === cleanDomain)
  );
  if (!matchedProject) return;

  const domainObj = matchedProject.customDomains?.find(
    (cd) => normalizeMockHost(cd.domain) === cleanDomain
  );
  let matchedPage = domainObj?.landingPageId
    ? matchedProject.landingPages.find((lp) => lp.id === domainObj.landingPageId)
    : undefined;

  if (!matchedPage) {
    matchedPage = matchedProject.landingPages.find(isPubliclyPublishedPage);
  }
  if (!matchedPage || !isPubliclyPublishedPage(matchedPage)) return;

  const updatedLandingPages = matchedProject.landingPages.map((p) =>
    p.id === matchedPage!.id ? { ...p, visitorCount: (p.visitorCount || 0) + 1 } : p
  );

  const updated = { ...matchedProject, landingPages: updatedLandingPages };
  projects = projects.map((p) => (p.id === matchedProject.id ? updated : p));
}

export async function recordPublicCtaByDomain(
  domain: string,
  payload: PublicCtaSubmissionPayload
): Promise<void> {
  await mockDelay(160);
  const cleanDomain = normalizeMockHost(domain);
  if (!cleanDomain) throw new Error("Validation page not found (404).");

  const matchedProject = projects.find((p) =>
    p.customDomains?.some((cd) => normalizeMockHost(cd.domain) === cleanDomain) ||
    p.landingPages?.some((lp) => lp.customDomain && normalizeMockHost(lp.customDomain.domain) === cleanDomain)
  );
  if (!matchedProject) throw new Error("Validation page not found (404).");

  const domainObj = matchedProject.customDomains?.find(
    (cd) => normalizeMockHost(cd.domain) === cleanDomain
  );
  let matchedPage = domainObj?.landingPageId
    ? matchedProject.landingPages.find((lp) => lp.id === domainObj.landingPageId)
    : undefined;

  if (!matchedPage) {
    matchedPage = matchedProject.landingPages.find(isPubliclyPublishedPage);
  }
  if (!matchedPage || !isPubliclyPublishedPage(matchedPage)) throw new Error("Validation page not found (404).");

  const isSignup = Boolean(payload.email && payload.email.trim());

  const updatedLandingPages = matchedProject.landingPages.map((p) =>
    p.id === matchedPage!.id
      ? {
          ...p,
          ctaClickCount: (p.ctaClickCount || 0) + 1,
          signupCount: isSignup ? (p.signupCount || 0) + 1 : p.signupCount || 0,
        }
      : p
  );

  const emailLabel = payload.email?.trim() || "Anonymous visitor";
  const newTimelineEvent = {
    id: `tl-dom-cta-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
    projectId: matchedProject.id,
    timestamp: new Date().toISOString(),
    label: "Custom domain conversion",
    detail: `Visitor converted on custom domain ${cleanDomain} (${emailLabel}) for action '${payload.action || matchedPage.cta}'.`,
    type: "experiment" as const,
  };

  let updatedSources = matchedProject.sources;
  let updatedClaims = matchedProject.claims;
  let updatedEvidence = matchedProject.evidence;

  if (isSignup) {
    const targetUrl = `https://${cleanDomain}`;
    const existingSource = matchedProject.sources.find(
      (s) => s.projectId === matchedProject.id && s.url?.toLowerCase() === targetUrl.toLowerCase()
    );

    let effectiveSourceId: string;
    if (existingSource) {
      effectiveSourceId = existingSource.id;
      const updatedSource: Source = {
        ...existingSource,
        note: `Direct visitor signup via '${payload.action || matchedPage.cta}' by ${emailLabel} on custom domain ${cleanDomain}`,
        capturedAt: new Date().toISOString(),
      };
      updatedSources = updatedSources.map((s) =>
        s.id === existingSource.id ? updatedSource : s
      );
    } else {
      effectiveSourceId = `src-dom-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
      const newSource: Source = {
        id: effectiveSourceId,
        projectId: matchedProject.id,
        title: `Custom Domain Conversion: ${matchedPage.headline}`,
        type: "analytics_event",
        publisher: `Custom Domain (${cleanDomain})`,
        url: targetUrl,
        capturedAt: new Date().toISOString(),
        status: "verified",
        note: `Direct visitor signup via '${payload.action || matchedPage.cta}' by ${emailLabel} on custom domain ${cleanDomain}`,
      };
      updatedSources = [newSource, ...updatedSources];
    }

    const clId = `cl-dom-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const evId = `ev-dom-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;

    const newClaim: Claim = {
      id: clId,
      projectId: matchedProject.id,
      text: `Verified custom domain visitor converted on ${cleanDomain} (${payload.action || matchedPage.cta})`,
      assumptionType: "demand",
      confidence: 85,
      status: "verified",
      evidenceIds: [evId],
    };

    const newEv: Evidence = {
      id: evId,
      projectId: matchedProject.id,
      claimId: clId,
      sourceId: effectiveSourceId,
      dimension: "demand",
      status: "verified",
      strength: "medium",
      summary: `High-intent waitlist signup by ${emailLabel} on custom domain ${cleanDomain} for '${payload.action || matchedPage.cta}'`,
      capturedAt: new Date().toISOString(),
    };

    updatedClaims = [newClaim, ...updatedClaims];
    updatedEvidence = [newEv, ...updatedEvidence];
  }

  const updated = updateProjectWithVerdict({
    ...matchedProject,
    landingPages: updatedLandingPages,
    sources: updatedSources,
    claims: updatedClaims,
    evidence: updatedEvidence,
    timeline: [newTimelineEvent, ...matchedProject.timeline],
  });

  projects = projects.map((p) => (p.id === matchedProject.id ? updated : p));
}

export async function addCustomDomain(
  projectId: string,
  payload: AddCustomDomainPayload
): Promise<CustomDomain> {
  await mockDelay(120);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const cleanDomain = normalizeMockHost(payload.domain);
  if (!cleanDomain) throw new Error("Domain name is required.");

  // Check collision across all projects
  const exists = projects.some((p) =>
    p.customDomains?.some((cd) => normalizeMockHost(cd.domain) === cleanDomain)
  );
  if (exists) {
    throw new Error(`Domain '${cleanDomain}' is already in use.`);
  }

  const landingPageId = payload.landingPageId || project.landingPages[0]?.id;
  const newDomain: CustomDomain = {
    id: `dom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
    projectId,
    landingPageId,
    domain: cleanDomain,
    verificationStatus: "pending",
    verificationToken: `token_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
    cnameTarget: "domains.anlyzr.dev",
    createdAt: new Date().toISOString(),
  };

  const currentDomains = project.customDomains || [];
  const updatedDomains = [newDomain, ...currentDomains];

  const updatedLandingPages = project.landingPages.map((lp) =>
    lp.id === landingPageId ? { ...lp, customDomain: newDomain } : lp
  );

  const updated: BusinessProject = {
    ...project,
    customDomains: updatedDomains,
    landingPages: updatedLandingPages,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((p) => (p.id === projectId ? updated : p));
  return newDomain;
}

export async function listCustomDomains(projectId: string): Promise<CustomDomain[]> {
  await mockDelay(60);
  const project = projects.find((p) => p.id === projectId);
  return project?.customDomains ? [...project.customDomains] : [];
}

export async function verifyCustomDomain(
  projectId: string,
  domainId: string
): Promise<VerifyCustomDomainResponse> {
  await mockDelay(300);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const domain = project.customDomains?.find((d) => d.id === domainId);
  if (!domain) throw new Error("Domain not found.");

  // In mock mode without real DNS, report pending instructions
  return {
    id: domain.id,
    domain: domain.domain,
    verificationStatus: domain.verificationStatus,
    verifiedAt: domain.verifiedAt,
    errorMessage: domain.verificationStatus === "verified" ? undefined : "CNAME record not detected yet. Use 'Simulate Verify (Dev Mode)' for instant verification.",
  };
}

export async function simulateVerifyCustomDomain(
  projectId: string,
  domainId: string
): Promise<VerifyCustomDomainResponse> {
  await mockDelay(150);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const domain = project.customDomains?.find((d) => d.id === domainId);
  if (!domain) throw new Error("Domain not found.");

  const verifiedAt = new Date().toISOString();
  const updatedDomain: CustomDomain = {
    ...domain,
    verificationStatus: "simulated",
    verifiedAt,
    simulated: true,
    errorMessage: undefined,
  };

  const updatedDomains = (project.customDomains || []).map((d) =>
    d.id === domainId ? updatedDomain : d
  );

  const updatedLandingPages = project.landingPages.map((lp) =>
    lp.id === domain.landingPageId || lp.customDomain?.id === domainId
      ? { ...lp, customDomain: updatedDomain }
      : lp
  );

  const updated: BusinessProject = {
    ...project,
    customDomains: updatedDomains,
    landingPages: updatedLandingPages,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((p) => (p.id === projectId ? updated : p));

  return {
    id: updatedDomain.id,
    domain: updatedDomain.domain,
    verificationStatus: "simulated",
    verifiedAt,
    simulated: true,
    message: "Domain simulation recorded in development mode; DNS ownership is unverified.",
  };
}

export async function deleteCustomDomain(
  projectId: string,
  domainId: string
): Promise<void> {
  await mockDelay(100);
  const project = projects.find((p) => p.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updatedDomains = (project.customDomains || []).filter((d) => d.id !== domainId);
  const updatedLandingPages = project.landingPages.map((lp) =>
    lp.customDomain?.id === domainId ? { ...lp, customDomain: undefined } : lp
  );

  const updated: BusinessProject = {
    ...project,
    customDomains: updatedDomains,
    landingPages: updatedLandingPages,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((p) => (p.id === projectId ? updated : p));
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

  const resolvedAudience = formatIcpAudience(updatedIcp) || resolveAudienceLabel({ ...project, icp: updatedIcp });
  const nextTargetCustomer =
    isGenericAudience(project.targetCustomer, project.analysisContext?.geography) ||
    !isGenericAudience(updates.buyerRole) ||
    Boolean(updates.industries?.length)
      ? resolvedAudience
      : project.targetCustomer;

  const updated = {
    ...project,
    targetCustomer: nextTargetCustomer,
    icp: updatedIcp,
    hypotheses: project.hypotheses.map((h) =>
      isGenericAudience(h.targetCustomer, project.analysisContext?.geography)
        ? { ...h, targetCustomer: resolvedAudience }
        : h,
    ),
    experiments: project.experiments.map((exp) =>
      exp.status !== "complete" && isGenericAudience(exp.audience, project.analysisContext?.geography)
        ? { ...exp, audience: resolvedAudience }
        : exp,
    ),
    landingPages: project.landingPages.map((lp) =>
      lp.state !== "complete" && isGenericAudience(lp.audience, project.analysisContext?.geography)
        ? { ...lp, audience: resolvedAudience }
        : lp,
    ),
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
    audience: resolveAudienceLabel(project),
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
  ensureDailyReset();
  return clone(subscription);
}

export async function updateSubscription(tier: SubscriptionTier): Promise<Subscription> {
  await mockDelay(180);
  const total = getDailyCreditsForTier(tier);
  subscription = {
    ...subscription,
    tier,
    creditsRemaining: total,
    creditsTotal: total,
    lastCreditReset: new Date().toISOString().slice(0, 10),
  };
  return clone(subscription);
}

export async function beginCheckout(payload: CheckoutSessionPayload): Promise<{ checkoutUrl: string; sessionId: string }> {
  await mockDelay(220);
  const intervalParam = payload.interval ? `&interval=${payload.interval}` : "";
  return {
    checkoutUrl: `https://checkout.stripe.mock/pay?tier=${payload.tier}${intervalParam}&session=${Date.now()}`,
    sessionId: `cs_test_${Date.now()}`,
  };
}

export async function openCustomerPortal(): Promise<{ portalUrl: string }> {
  await mockDelay(150);
  return {
    portalUrl: "/settings?portal=mock_session",
  };
}

export function resetMockState() {
  projects = clone(mockProjects);
  subscription = clone(mockSubscription);
}

// ==========================================
// OUTREACH CAMPAIGN DISPATCH (mock stubs)
// ==========================================

export async function dispatchCampaign(
  projectId: string,
  campaignId: string
): Promise<import("../contracts").DispatchStartedResult> {
  await mockDelay(300);
  const project = projects.find((item) => item.id === projectId);
  const campaign = project?.campaigns.find((item) => item.id === campaignId);
  if (!project || !campaign) throw new Error("Campaign not found.");
  const recipients = campaign.readyProspectIds.map((id) => project.prospects.find((item) => item.id === id));
  if (recipients.some((prospect) => !prospect?.recipientEmail || prospect.verificationState !== "verified")) {
    throw new Error("Every ready prospect needs a verified recipient email before dispatch.");
  }
  return { campaignId, queuedCount: recipients.length, status: "dispatching" };
}

export async function getCampaignDeliveryStatus(
  projectId: string,
  campaignId: string
): Promise<import("../contracts").DeliveryLog[]> {
  await mockDelay(200);
  const now = new Date().toISOString();
  return [
    {
      id: `dl-${projectId.slice(0, 4)}-${campaignId.slice(0, 4)}-1`,
      outreachMessageId: "msg-mock-1",
      toEmail: "finance.ops@acme-corp.example.com",
      status: "sent",
      provider: "console",
      attemptCount: 1,
      deliveredAt: now,
      lastAttemptedAt: now,
      errorMessage: undefined,
      openCount: 0,
      clickCount: 0,
    },
    {
      id: "dl-mock-2",
      outreachMessageId: "msg-mock-2",
      toEmail: "cfo@globex-inc.example.com",
      status: "queued",
      provider: "console",
      attemptCount: 0,
      deliveredAt: undefined,
      lastAttemptedAt: undefined,
      errorMessage: undefined,
      openCount: 0,
      clickCount: 0,
    },
    {
      id: "dl-mock-3",
      outreachMessageId: "msg-mock-3",
      toEmail: "ops@initech.example.com",
      status: "failed",
      provider: "console",
      attemptCount: 3,
      deliveredAt: undefined,
      lastAttemptedAt: now,
      errorMessage: "SMTP connection refused (mock)",
      openCount: 0,
      clickCount: 0,
    },
  ];
}

import type { BusinessProject, ProjectDraft } from "../../domain/project";
import type { BusinessCategory } from "../../domain/demand";
import type { Claim, Evidence, Source } from "../../domain/evidence";
import type { ValidationLandingPage } from "../../domain/experiment";
import type { Subscription, SubscriptionTier } from "../../domain/subscription";
import type {
  AddEvidencePayload,
  CreateExperimentPayload,
  LandingMetricsPayload,
  RecordExperimentPayload,
  ReplyPayload,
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
  return {
    ...project,
    confidence: evalResult.confidence,
    health: evalResult.health,
    decision: evalResult.decision,
    stage: evalResult.stage,
    decisionProvenance: evalResult.provenance,
    updatedAt: new Date().toISOString(),
  };
}

export async function listProjects(): Promise<BusinessProject[]> {
  await mockDelay();
  return clone(projects);
}

export async function getProject(projectId: string): Promise<BusinessProject | null> {
  await mockDelay(140);
  const found = projects.find((project) => project.id === projectId);
  return found ? clone(found) : null;
}

export async function createProject(draft: ProjectDraft): Promise<BusinessProject> {
  await mockDelay(520);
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

export async function runMockResearch(projectId: string): Promise<BusinessProject> {
  await mockDelay(820);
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

export async function approveCampaign(projectId: string, campaignId: string): Promise<BusinessProject> {
  await mockDelay(360);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const campaign = project.campaigns.find((c) => c.id === campaignId);
  if (!campaign) throw new Error("Campaign not found.");

  const readySet = new Set(campaign.readyProspectIds);

  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    campaigns: project.campaigns.map((c) =>
      c.id === campaignId ? { ...c, status: "approved" as const } : c
    ),
    prospects: project.prospects.map((p) =>
      readySet.has(p.id) ? { ...p, state: "contacted" as const } : p
    ),
    timeline: [
      {
        id: `tl-campaign-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: `Outreach batch approved (${campaign.readyProspectIds.length} prospects)`,
        detail: `Approved ready prospect batch for ${campaign.name}. State transitioned to contacted.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function addEvidence(projectId: string, payload: AddEvidencePayload): Promise<BusinessProject> {
  await mockDelay(340);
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
  await mockDelay(220);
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

export async function recordExperimentResult(
  projectId: string,
  experimentId: string,
  payload: RecordExperimentPayload
): Promise<BusinessProject> {
  await mockDelay(400);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const exp = project.experiments.find((e) => e.id === experimentId);
  if (!exp) throw new Error("Experiment not found.");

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

export async function recordCampaignReplies(
  projectId: string,
  campaignId: string,
  replies: ReplyPayload[]
): Promise<BusinessProject> {
  await mockDelay(420);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const campaign = project.campaigns.find((c) => c.id === campaignId);
  if (!campaign) throw new Error("Campaign not found.");

  const newEvidenceItems: Evidence[] = [];
  const newClaims: Claim[] = [];
  const newSources: Source[] = [];
  const updatedReplyInsights = [...project.replyInsights];

  for (const reply of replies) {
    const existingIndex = updatedReplyInsights.findIndex((r) => r.label === reply.label);
    const sourceId = `src-reply-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const claimId = `cl-reply-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;
    const evidenceId = `ev-reply-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`;

    const isNegative = reply.label === "negative" || reply.label === "price_concern" || reply.label === "wrong_person";
    const dimension = reply.label === "price_concern" ? "willingness_to_pay" : "demand";

    const newSource: Source = {
      id: sourceId,
      projectId,
      title: `Outreach Response (${reply.label})`,
      type: "outreach_reply",
      publisher: campaign.name,
      capturedAt: new Date().toISOString(),
      status: isNegative ? "contradictory" : "verified",
      note: reply.quote || `Response classified as ${reply.label}.`,
    };

    const newClaim: Claim = {
      id: claimId,
      projectId,
      text: reply.quote ? `Prospect stated: "${reply.quote}"` : `Outreach batch yielded response classified as ${reply.label}`,
      assumptionType: dimension,
      confidence: 75,
      status: isNegative ? "contradictory" : "verified",
      evidenceIds: [evidenceId],
    };

    const newEv: Evidence = {
      id: evidenceId,
      projectId,
      claimId,
      summary: reply.quote ? `Quote: "${reply.quote}"` : `Outreach reply signal: ${reply.label.replaceAll("_", " ")}`,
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
  }

  const updatedProspects = project.prospects.map((p) => {
    if (p.state === "contacted") {
      const positive = replies.some((r) => r.label === "positive" || r.label === "interview_accepted" || r.label === "pilot_interest");
      return { ...p, state: positive ? ("interested" as const) : ("replied" as const) };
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
        detail: `Ingested campaign reply signals into evidence ledger and updated prospects state.`,
        type: "outreach",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateLandingPage(
  projectId: string,
  pageId: string,
  updates: Partial<ValidationLandingPage>
): Promise<BusinessProject> {
  await mockDelay(260);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updatedLandingPages = project.landingPages.map((lp) =>
    lp.id === pageId ? { ...lp, ...updates } : lp
  );

  const updated = {
    ...project,
    landingPages: updatedLandingPages,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function recordLandingPageMetrics(
  projectId: string,
  pageId: string,
  metrics: LandingMetricsPayload
): Promise<BusinessProject> {
  await mockDelay(450);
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
    page.id === pageId ? { ...page, state: "complete" as const } : page
  );

  // Attach evidence to current hypothesis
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

export async function createExperiment(
  projectId: string,
  payload: CreateExperimentPayload
): Promise<BusinessProject> {
  await mockDelay(320);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const expId = `exp-${payload.type}-${Date.now()}`;
  const newExp = {
    id: expId,
    projectId,
    type: payload.type,
    status: "running" as const,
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
        state: "unknown" as const,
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
        label: `Validation experiment launched (${payload.type.replaceAll("_", " ")})`,
        detail: `New experiment created to test hypothesis: "${payload.hypothesis}"`,
        type: "experiment",
      },
      ...project.timeline,
    ],
  });

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function updateIcp(
  projectId: string,
  updates: Partial<import("../../domain/demand").IcpProfile>
): Promise<BusinessProject> {
  await mockDelay(260);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const updatedIcp: import("../../domain/demand").IcpProfile = {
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



export async function updateValidationCategory(
  projectId: string,
  category: BusinessCategory
): Promise<BusinessProject> {
  await mockDelay(240);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");

  const isB2B = category.startsWith("b2b");
  const updatedRoute = {
    category,
    label: category.replaceAll("_", " ").toUpperCase(),
    strategy: isB2B
      ? "Validate problem urgency with targeted B2B prospect discovery and structured validation outreach."
      : "Validate audience urgency with a simple landing page, waitlist, and audience interviews.",
    recommendedTests: isB2B
      ? ["ICP refinement", "Prospect discovery", "Batch validation outreach"]
      : ["Landing page test", "Waitlist signup", "Problem interviews"],
  };

  const updated = {
    ...project,
    validationRoute: updatedRoute,
    updatedAt: new Date().toISOString(),
  };

  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function createBranch(projectId: string): Promise<BusinessProject> {
  await mockDelay(280);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  const branch = {
    id: `branch-${Date.now()}`,
    projectId,
    parentBranchId: project.branches[0]?.id,
    name: "Narrower validation branch",
    reason: "Created to test a sharper customer, pain, or positioning assumption before build.",
    assumptionsChanged: ["Target customer", "Value proposition", "Validation metric"],
    verdict: "test_demand" as const,
    status: "testing" as const,
    confidence: Math.min(85, project.confidence + 8),
  };
  const updated = updateProjectWithVerdict({
    ...project,
    branches: [...project.branches, branch],
    stage: "repositioning" as const,
    timeline: [
      {
        id: `tl-branch-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Branch created",
        detail: "A narrower validation branch was created from the current hypothesis.",
        type: "branch" as const,
      },
      ...project.timeline,
    ],
  });
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function launchMarketingExperiment(projectId: string): Promise<BusinessProject> {
  await mockDelay(320);
  const project = projects.find((item) => item.id === projectId);
  if (!project) throw new Error("Project not found.");
  const updated: BusinessProject = updateProjectWithVerdict({
    ...project,
    experiments: [
      {
        id: `exp-marketing-${Date.now()}`,
        projectId,
        type: "content",
        status: "running",
        hypothesis: "Sharper positioning will attract higher-intent validation conversations.",
        method: "Run the latest marketing iteration as a small content or outreach test.",
        audience: project.targetCustomer,
        expectedOutcome: "Two qualified conversations or one pilot-interest signal.",
        startDate: new Date().toISOString().slice(0, 10),
        metrics: [{ label: "Qualified conversations", target: "2", current: "0", state: "unknown" }],
        evidenceGenerated: [],
      },
      ...project.experiments,
    ],
    timeline: [
      {
        id: `tl-marketing-${Date.now()}`,
        projectId,
        timestamp: new Date().toISOString(),
        label: "Validation experiment launched",
        detail: "New mock marketing experiment created from diagnosis and positioning work.",
        type: "experiment",
      },
      ...project.timeline,
    ],
  });
  projects = projects.map((item) => (item.id === projectId ? updated : item));
  return clone(updated);
}

export async function getSubscription(): Promise<Subscription> {
  await mockDelay(120);
  return clone(subscription);
}

export async function updateSubscription(tier: SubscriptionTier): Promise<Subscription> {
  await mockDelay(260);
  subscription = {
    ...subscription,
    tier,
    creditsRemaining: tier === "free" ? subscription.creditsRemaining : 100,
    creditsTotal: tier === "free" ? subscription.creditsTotal : 100,
  };
  return clone(subscription);
}

export function resetMockState() {
  projects = clone(mockProjects);
  subscription = clone(mockSubscription);
}

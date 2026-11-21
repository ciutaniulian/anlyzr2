import type {
  Branch,
  BusinessHypothesis,
  BusinessProject,
  Competitor,
  CustomerAnalysis,
  Economics,
  MarketAnalysis,
  Risk,
} from "./project";
import type { BusinessCategory, Prospect, ValidationRoute } from "./demand";
import { resolveAudienceLabel } from "./audience";

function normalizeHypothesis(
  raw: Partial<BusinessHypothesis> | null | undefined,
  index: number,
  projectId: string,
  fallbackTargetCustomer: string,
  fallbackConfidence: number,
  defaultStatement: string
): BusinessHypothesis {
  return {
    ...raw,
    id: raw?.id || `hyp-${projectId}-${index + 1}`,
    projectId: raw?.projectId || projectId,
    category: raw?.category || "demand",
    statement: raw?.statement || defaultStatement,
    targetCustomer: raw?.targetCustomer || fallbackTargetCustomer,
    status: raw?.status || "untested",
    confidence: typeof raw?.confidence === "number" ? raw.confidence : fallbackConfidence,
    supportingEvidenceIds: Array.isArray(raw?.supportingEvidenceIds) ? raw!.supportingEvidenceIds : [],
    contradictingEvidenceIds: Array.isArray(raw?.contradictingEvidenceIds) ? raw!.contradictingEvidenceIds : [],
    relatedExperimentIds: Array.isArray(raw?.relatedExperimentIds) ? raw!.relatedExperimentIds : [],
    unresolvedQuestion: raw?.unresolvedQuestion ?? "Will target buyers commit before a product exists?",
    riskiest: Boolean(raw?.riskiest),
  };
}

function normalizeBranch(
  raw: Partial<Branch> | null | undefined,
  index: number,
  projectId: string
): Branch {
  return {
    ...raw,
    id: raw?.id || `branch-${projectId}-${index + 1}`,
    projectId: raw?.projectId || projectId,
    name: raw?.name || "Pivot Branch",
    reason: raw?.reason ?? "",
    assumptionsChanged: Array.isArray(raw?.assumptionsChanged) ? raw!.assumptionsChanged : [],
    verdict: raw?.verdict || "test_demand",
    status: raw?.status || "active",
    confidence: typeof raw?.confidence === "number" ? raw.confidence : 25,
  };
}

function normalizeProspect(
  raw: Partial<Prospect> | null | undefined,
  index: number,
  projectId: string
): Prospect {
  return {
    ...raw,
    id: raw?.id || `prospect-${projectId}-${index + 1}`,
    projectId: raw?.projectId || projectId,
    company: raw?.company ?? "",
    website: raw?.website ?? "",
    industry: raw?.industry ?? "",
    location: raw?.location ?? "",
    employeeCount: raw?.employeeCount ?? "",
    fitScore: typeof raw?.fitScore === "number" ? raw.fitScore : 0,
    reasonForFit: raw?.reasonForFit ?? "",
    probablePain: raw?.probablePain ?? "",
    suggestedBuyer: raw?.suggestedBuyer ?? "",
    contacts: Array.isArray(raw?.contacts) ? raw!.contacts : [],
    state: raw?.state || "discovered",
    verificationState: raw?.verificationState || "synthetic",
  };
}

export function normalizeProject(raw: Partial<BusinessProject> | null | undefined): BusinessProject {
  const id = raw?.id || `proj-${Date.now()}`;
  const name = raw?.name || "Untitled Project";
  const originalIdea = raw?.originalIdea || "";
  const targetCustomer = resolveAudienceLabel({
    targetCustomer: raw?.targetCustomer,
    icp: raw?.icp,
    geography: raw?.analysisContext?.geography,
  });
  const confidence = typeof raw?.confidence === "number" ? raw.confidence : 35;
  const stage = raw?.stage || "idea";
  const decision = raw?.decision || "research_more";
  const health = raw?.health || "unknown";

  const defaultStatement = originalIdea
    ? `Target buyers will value and commit to ${name || originalIdea}`
    : "Core value proposition is viable and in demand.";

  const rawHypotheses = Array.isArray(raw?.hypotheses)
    ? raw!.hypotheses
        .filter((h): h is BusinessHypothesis => Boolean(h))
        .map((h, idx) => normalizeHypothesis(h, idx, id, targetCustomer, confidence, defaultStatement))
    : [];

  const defaultHypothesis: BusinessHypothesis = normalizeHypothesis(
    {
      id: `hyp-${id}-1`,
      projectId: id,
      category: "demand",
      statement: defaultStatement,
      targetCustomer,
      status: "untested",
      confidence,
      supportingEvidenceIds: [],
      contradictingEvidenceIds: [],
      relatedExperimentIds: [],
      unresolvedQuestion: "Will target buyers commit before a product exists?",
      riskiest: true,
    },
    0,
    id,
    targetCustomer,
    confidence,
    defaultStatement
  );

  const currentHypothesis: BusinessHypothesis = raw?.currentHypothesis
    ? normalizeHypothesis(raw.currentHypothesis, 0, id, targetCustomer, confidence, defaultStatement)
    : rawHypotheses.find((h) => h.riskiest) ?? rawHypotheses[0] ?? defaultHypothesis;

  const hypotheses: BusinessHypothesis[] =
    rawHypotheses.length > 0 ? rawHypotheses : [currentHypothesis];

  const defaultMarket: MarketAnalysis = {
    description: (raw as { description?: string })?.description || originalIdea || "Market analysis in progress",
    maturity: "unknown",
    trendDirection: "unclear",
    signals: [],
    risks: [],
    segmentAttractiveness: 50,
    unresolvedQuestions: [`Will ${targetCustomer} pay for this solution?`],
  };

  const defaultCustomer: CustomerAnalysis = {
    icp: targetCustomer,
    pains: [],
    alternatives: [],
    urgency: "medium",
    buyer: targetCustomer,
    user: targetCustomer,
    willingnessToPay: "Unverified",
    buyingTriggers: [],
    objections: [],
  };

  const defaultEconomics: Economics = {
    pricingHypotheses: [],
    estimatedCac: "TBD",
    estimatedLtv: "TBD",
    grossMarginAssumption: "TBD",
    paybackAssumption: "TBD",
    usageCost: "TBD",
    willingnessToPaySignals: [],
  };

  const category: BusinessCategory =
    raw?.validationRoute?.category ||
    ((raw as { businessCategory?: BusinessCategory })?.businessCategory as BusinessCategory) ||
    "b2b_saas";

  const validationRoute: ValidationRoute = raw?.validationRoute
    ? {
        ...raw.validationRoute,
        category: raw.validationRoute.category || category,
        label: raw.validationRoute.label || "Next buyer test",
        strategy:
          raw.validationRoute.strategy ||
          "Ask target buyers for a concrete pilot commitment before building.",
        recommendedTests: Array.isArray(raw.validationRoute.recommendedTests)
          ? raw.validationRoute.recommendedTests
          : [],
      }
    : {
        category,
        label: "Next buyer test",
        strategy: "Ask target buyers for a concrete pilot commitment before building.",
        recommendedTests: [],
      };

  const customDomains = Array.isArray(raw?.customDomains) ? raw!.customDomains : [];
  const landingPages = Array.isArray(raw?.landingPages)
    ? raw!.landingPages.map((lp, idx) => {
        const linkedDomain =
          lp.customDomain ??
          customDomains.find((d) => d.landingPageId === lp.id || (!d.landingPageId && idx === 0));
        return linkedDomain ? { ...lp, customDomain: linkedDomain } : lp;
      })
    : [];

  return {
    ...raw,
    id,
    name,
    originalIdea,
    targetCustomer,
    currentHypothesis,
    hypotheses,
    stage,
    decision,
    confidence,
    health,
    validationRoute,
    evidenceStrength: Array.isArray(raw?.evidenceStrength) ? raw!.evidenceStrength : [],
    claims: Array.isArray(raw?.claims) ? raw!.claims : [],
    evidence: Array.isArray(raw?.evidence) ? raw!.evidence : [],
    sources: Array.isArray(raw?.sources) ? raw!.sources : [],
    experiments: Array.isArray(raw?.experiments) ? raw!.experiments : [],
    landingPages,
    customDomains,
    prospects: Array.isArray(raw?.prospects)
      ? raw!.prospects.map((p, idx) => normalizeProspect(p, idx, id))
      : [],
    outreachMessages: Array.isArray(raw?.outreachMessages) ? raw!.outreachMessages : [],
    campaigns: Array.isArray(raw?.campaigns) ? raw!.campaigns : [],
    replyInsights: Array.isArray(raw?.replyInsights) ? raw!.replyInsights : [],
    branches: Array.isArray(raw?.branches)
      ? raw!.branches.map((b, idx) => normalizeBranch(b, idx, id))
      : [],
    autonomousRuns: Array.isArray(raw?.autonomousRuns) ? raw!.autonomousRuns : [],
    marketingIterations: Array.isArray(raw?.marketingIterations) ? raw!.marketingIterations : [],
    metrics: Array.isArray(raw?.metrics) ? raw!.metrics : [],
    timeline: Array.isArray(raw?.timeline) ? raw!.timeline : [],
    market: raw?.market ?? defaultMarket,
    customer: raw?.customer ?? defaultCustomer,
    competitors: (Array.isArray(raw?.competitors) ? raw!.competitors : []) as Competitor[],
    risks: (Array.isArray(raw?.risks) ? raw!.risks : []) as Risk[],
    economics: raw?.economics ?? defaultEconomics,
    updatedAt: raw?.updatedAt || new Date().toISOString(),
    synthetic: Boolean(raw?.synthetic),
  };
}

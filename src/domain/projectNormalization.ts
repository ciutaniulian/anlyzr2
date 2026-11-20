import type {
  BusinessHypothesis,
  BusinessProject,
  Competitor,
  CustomerAnalysis,
  Economics,
  MarketAnalysis,
  Risk,
} from "./project";
import type { BusinessCategory, ValidationRoute } from "./demand";
import { resolveAudienceLabel } from "./audience";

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

  const rawHypotheses = Array.isArray(raw?.hypotheses) ? raw!.hypotheses : [];

  const defaultHypothesis: BusinessHypothesis = {
    id: `hyp-${id}-1`,
    projectId: id,
    category: "demand",
    statement: originalIdea
      ? `Target buyers will value and commit to ${name || originalIdea}`
      : "Core value proposition is viable and in demand.",
    targetCustomer,
    status: "untested",
    confidence,
    supportingEvidenceIds: [],
    contradictingEvidenceIds: [],
    relatedExperimentIds: [],
    unresolvedQuestion: "Will target buyers commit before a product exists?",
    riskiest: true,
  };

  const currentHypothesis: BusinessHypothesis =
    raw?.currentHypothesis ??
    rawHypotheses.find((h) => h?.riskiest) ??
    rawHypotheses[0] ??
    defaultHypothesis;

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
    ((raw as { businessCategory?: BusinessCategory })?.businessCategory as BusinessCategory) || "b2b_saas";

  const validationRoute: ValidationRoute = raw?.validationRoute ?? {
    category,
    label: "Next buyer test",
    strategy: "Ask target buyers for a concrete pilot commitment before building.",
    recommendedTests: [],
  };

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
    landingPages: Array.isArray(raw?.landingPages) ? raw!.landingPages : [],
    customDomains: Array.isArray(raw?.customDomains) ? raw!.customDomains : [],
    prospects: Array.isArray(raw?.prospects) ? raw!.prospects : [],
    outreachMessages: Array.isArray(raw?.outreachMessages) ? raw!.outreachMessages : [],
    campaigns: Array.isArray(raw?.campaigns) ? raw!.campaigns : [],
    replyInsights: Array.isArray(raw?.replyInsights) ? raw!.replyInsights : [],
    branches: Array.isArray(raw?.branches) ? raw!.branches : [],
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

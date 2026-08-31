import type { Campaign, IcpProfile, OutreachMessage, Prospect, ReplyInsight, ValidationRoute } from "./demand";
import type { Claim, Evidence, EvidenceScore, Source } from "./evidence";
import type { Experiment, ValidationLandingPage } from "./experiment";

export type ProjectStage =
  | "idea"
  | "research"
  | "validation"
  | "demand_testing"
  | "building"
  | "launch"
  | "growth_learning"
  | "repositioning"
  | "archived";

export type DecisionState = "research_more" | "test_demand" | "build" | "pivot" | "pause" | "stop";

export type HypothesisCategory = "problem" | "demand" | "willingness_to_pay" | "acquisition" | "positioning";
export type HypothesisStatus = "untested" | "weak" | "supported" | "contradicted" | "invalidated";
export type AutonomousValidationGoal =
  | "validate_current_idea"
  | "find_strongest_positioning"
  | "stress_test_business_model"
  | "explore_pivot_options";
export type AutonomousValidationStatus = "queued" | "running" | "completed" | "stopped";
export type AutonomousValidationStage =
  | "decomposition"
  | "assumptions"
  | "research"
  | "stress_test"
  | "adaptation"
  | "feasibility"
  | "decision";

export interface BusinessHypothesis {
  id: string;
  projectId: string;
  category: HypothesisCategory;
  statement: string;
  targetCustomer: string;
  status: HypothesisStatus;
  confidence: number;
  supportingEvidenceIds: string[];
  contradictingEvidenceIds: string[];
  relatedExperimentIds: string[];
  unresolvedQuestion: string;
  changedFromParent?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DecisionProvenance {
  verdictReason: string;
  strongestSupport: string;
  strongestContradiction: string;
  biggestUnknown: string;
  nextRecommendedAction: string;
}

export interface MarketAnalysis {
  description: string;
  maturity: "nascent" | "growing" | "mature" | "contracting";
  trendDirection: "up" | "flat" | "down" | "unclear";
  signals: string[];
  risks: string[];
  segmentAttractiveness: number;
  unresolvedQuestions: string[];
}

export interface CustomerAnalysis {
  icp: string;
  pains: string[];
  alternatives: string[];
  urgency: "low" | "medium" | "high";
  buyer: string;
  user: string;
  willingnessToPay: string;
  buyingTriggers: string[];
  objections: string[];
}

export interface Competitor {
  id: string;
  name: string;
  positioning: string;
  features: string[];
  strengths: string[];
  weaknesses: string[];
  pricing: string;
  targetCustomer: string;
  overlap: number;
  threatLevel: "low" | "medium" | "high";
  differentiationOpportunities: string[];
  dataStatus: "synthetic" | "inferred" | "verified" | "stale";
}

export interface Risk {
  id: string;
  category: "business" | "technical" | "regulatory" | "distribution" | "market" | "execution";
  title: string;
  severity: "low" | "medium" | "high" | "critical";
  likelihood: "low" | "medium" | "high";
  evidenceIds: string[];
  mitigation: string;
  status: "open" | "testing" | "mitigated" | "accepted";
}

export interface Economics {
  pricingHypotheses: string[];
  estimatedCac: string;
  estimatedLtv: string;
  grossMarginAssumption: string;
  paybackAssumption: string;
  usageCost: string;
  willingnessToPaySignals: string[];
}

export interface Branch {
  id: string;
  projectId: string;
  parentBranchId?: string;
  name: string;
  reason: string;
  assumptionsChanged: string[];
  changedTargetCustomer?: string;
  changedValueProposition?: string;
  unresolvedQuestion?: string;
  intendedExperiment?: string;
  verdict: DecisionState;
  status: "active" | "testing" | "promoted" | "rejected" | "paused";
  confidence: number;
  createdAt?: string;
}

export interface AutonomousValidationRun {
  id: string;
  projectId: string;
  status: AutonomousValidationStatus;
  goal: AutonomousValidationGoal;
  maxIterations: 1 | 3 | 5;
  constraints?: string;
  currentIteration: number;
  currentStage: AutonomousValidationStage;
  createdAt: string;
  completedAt?: string;
  branchIds: string[];
  summary?: string;
  unresolvedRisk?: string;
  recommendedNextAction?: string;
  recommendedDecision?: DecisionState;
  recommendedNextExperiment?: string;
  evidenceStatus: "mock_unverified";
}

export interface MarketingIteration {
  id: string;
  projectId: string;
  previousMessage: string;
  newHypothesis: string;
  newPositioning: string;
  headline: string;
  valueProposition: string;
  cta: string;
  channel: string;
  expectedEffect: string;
  performance: string;
  conclusion: string;
}

export interface BusinessMetric {
  label: string;
  value: string;
  state: "healthy" | "weak" | "unknown";
}

export interface TimelineEvent {
  id: string;
  projectId: string;
  timestamp: string;
  label: string;
  detail: string;
  type: "project" | "research" | "evidence" | "experiment" | "outreach" | "branch" | "decision" | "diagnosis" | "autonomous_validation";
}

export interface BusinessProject {
  id: string;
  name: string;
  originalIdea: string;
  targetCustomer: string;
  currentHypothesis: BusinessHypothesis;
  hypotheses: BusinessHypothesis[];
  stage: ProjectStage;
  decision: DecisionState;
  decisionProvenance?: DecisionProvenance;
  recommendedDecision?: DecisionState;
  recommendedProvenance?: DecisionProvenance;
  userDecision?: DecisionState;
  userDecisionProvenance?: DecisionProvenance;
  confidence: number;
  evidenceStrength: EvidenceScore[];
  health: "unknown" | "weak" | "promising" | "strong";
  validationRoute: ValidationRoute;
  market: MarketAnalysis;
  customer: CustomerAnalysis;
  competitors: Competitor[];
  risks: Risk[];
  economics: Economics;
  claims: Claim[];
  evidence: Evidence[];
  sources: Source[];
  experiments: Experiment[];
  landingPages: ValidationLandingPage[];
  icp?: IcpProfile;
  prospects: Prospect[];
  outreachMessages: OutreachMessage[];
  campaigns: Campaign[];
  replyInsights: ReplyInsight[];
  branches: Branch[];
  autonomousRuns?: AutonomousValidationRun[];
  marketingIterations: MarketingIteration[];
  metrics: BusinessMetric[];
  timeline: TimelineEvent[];
  updatedAt: string;
  isArchived?: boolean;
  archivedAt?: string;
  synthetic: true;
}

export interface ProjectDraft {
  idea: string;
  targetCustomer: string;
  categoryHint?: string;
}

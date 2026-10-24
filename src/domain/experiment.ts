import type { CustomDomain } from "../types/customDomain";
import type { EvidenceKind } from "./evidence";
import type { DecisionState } from "./project";

export type ExperimentType =
  | "interview"
  | "outreach"
  | "landing_page"
  | "waitlist"
  | "pricing"
  | "ad"
  | "content"
  | "survey"
  | "pilot"
  | "preorder"
  | "community_post";

export type ExperimentStatus = "draft" | "recommended" | "running" | "needs_review" | "complete" | "paused";

export const VALID_EXPERIMENT_TRANSITIONS: Record<ExperimentStatus, ExperimentStatus[]> = {
  draft: ["running"],
  recommended: ["running"],
  running: ["paused", "needs_review", "complete"],
  paused: ["running"],
  needs_review: ["complete"],
  complete: [],
};

export function isValidExperimentTransition(current: ExperimentStatus, next: ExperimentStatus): boolean {
  if (current === next) return true;
  return VALID_EXPERIMENT_TRANSITIONS[current]?.includes(next) ?? false;
}

export interface ExperimentMetric {
  label: string;
  target: string;
  current: string;
  state: "unknown" | "behind" | "on_track" | "met" | "missed";
}

export type ExperimentMetricUnit = "count" | "percent";
export type ExperimentResultOutcome = "success" | "failure" | "inconclusive";

/** A predeclared rule for interpreting a result; both thresholds use >=. */
export interface ExperimentDecisionRule {
  successThreshold: number;
  failureThreshold: number;
  minimumSampleSize: number;
  unit: ExperimentMetricUnit;
}

export function classifyExperimentResult(
  rule: ExperimentDecisionRule | undefined,
  observedValue: number | undefined,
  observedSampleSize: number | undefined,
): ExperimentResultOutcome | undefined {
  if (!rule || observedValue === undefined || observedSampleSize === undefined) return undefined;
  if (observedSampleSize < rule.minimumSampleSize) return "inconclusive";
  if (observedValue >= rule.successThreshold) return "success";
  if (observedValue <= rule.failureThreshold) return "failure";
  return "inconclusive";
}

export interface Experiment {
  id: string;
  projectId: string;
  /** Optional so projects created before explicit linkage remain readable. */
  hypothesisId?: string;
  type: ExperimentType;
  status: ExperimentStatus;
  hypothesis: string;
  method: string;
  audience: string;
  expectedOutcome: string;
  actualOutcome?: string;
  startDate?: string;
  metrics: ExperimentMetric[];
  evidenceGenerated: string[];
  interpretation?: string;
  decision?: DecisionState;
  decisionRule?: ExperimentDecisionRule;
  observedValue?: number;
  observedSampleSize?: number;
  resultOutcome?: ExperimentResultOutcome;
  decisionReason?: string;
  resultEvidenceKind?: EvidenceKind;
}

export interface ValidationLandingPage {
  id: string;
  projectId: string;
  slug?: string;
  hypothesisId?: string;
  hypothesis: string;
  audience: string;
  headline: string;
  subheadline: string;
  valueProposition: string;
  valuePropBullets?: string[];
  cta: "Join waitlist" | "Request pilot" | "Book discovery call" | "Get early access" | "Reserve spot" | "Notify me";
  trustElements: string[];
  trustDisclaimerText?: string;
  pricingSignal: string;
  successCriteria?: string;
  state: "draft" | "preview" | "published" | "published_mock" | "complete";
  visitorCount?: number;
  ctaClickCount?: number;
  signupCount?: number;
  publishedAt?: string;
  customDomain?: CustomDomain;
}

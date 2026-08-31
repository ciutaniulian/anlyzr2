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

export interface Experiment {
  id: string;
  projectId: string;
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
  decision?: "research_more" | "test_demand" | "build" | "pivot" | "pause" | "stop";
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
  state: "draft" | "preview" | "published_mock" | "complete";
  visitorCount?: number;
  ctaClickCount?: number;
  signupCount?: number;
  publishedAt?: string;
}

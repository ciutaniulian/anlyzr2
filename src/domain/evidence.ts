export type EvidenceStatus =
  | "synthetic"
  | "discovered"
  | "retrieved"
  | "user_supplied"
  | "verified"
  | "contradictory"
  | "stale"
  | "failed"
  | "unverified";

export type SourceType =
  | "market_report"
  | "website"
  | "uploaded_document"
  | "interview"
  | "outreach_reply"
  | "analytics_event"
  | "user_observation"
  | "dataset";

export type EvidenceDimension =
  | "market"
  | "customer_problem"
  | "demand"
  | "willingness_to_pay"
  | "differentiation"
  | "acquisition"
  | "economics";

export const EVIDENCE_DIMENSIONS: EvidenceDimension[] = [
  "market",
  "customer_problem",
  "demand",
  "willingness_to_pay",
  "differentiation",
  "acquisition",
  "economics",
];

export const EVIDENCE_DIMENSION_LABELS: Record<EvidenceDimension, string> = {
  market: "Market Size & Growth",
  customer_problem: "Customer Problem Urgency",
  demand: "Market Demand Signal",
  willingness_to_pay: "Willingness to Pay",
  differentiation: "Competitive Differentiation",
  acquisition: "Customer Acquisition",
  economics: "Unit Economics",
};

export const SOURCE_TYPES: SourceType[] = [
  "market_report",
  "website",
  "uploaded_document",
  "interview",
  "outreach_reply",
  "analytics_event",
  "user_observation",
  "dataset",
];

export const SOURCE_TYPE_LABELS: Record<SourceType, string> = {
  market_report: "Market Report",
  website: "Public Website",
  uploaded_document: "Uploaded Document",
  interview: "Customer Interview",
  outreach_reply: "Outreach Reply",
  analytics_event: "Analytics Event",
  user_observation: "User Observation",
  dataset: "Dataset / Benchmark",
};

export interface Source {
  id: string;
  projectId: string;
  title: string;
  type: SourceType;
  publisher: string;
  url?: string;
  capturedAt: string;
  status: EvidenceStatus;
  note: string;
}

export interface Evidence {
  id: string;
  projectId: string;
  claimId: string;
  summary: string;
  sourceId: string;
  status: EvidenceStatus;
  strength: "weak" | "medium" | "strong";
  dimension: EvidenceDimension;
  capturedAt: string;
}

export interface Claim {
  id: string;
  projectId: string;
  text: string;
  assumptionType: EvidenceDimension;
  confidence: number;
  status: EvidenceStatus;
  evidenceIds: string[];
}

export interface EvidenceScore {
  dimension: EvidenceDimension;
  score: number;
  evidenceIds: string[];
  unresolvedQuestion: string;
}

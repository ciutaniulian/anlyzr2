export type EvidenceStatus =
  | "synthetic"
  | "discovered"
  | "retrieved"
  | "inferred"
  | "user_supplied"
  | "verified"
  | "contradictory"
  | "stale"
  | "failed"
  | "unverified";

export type SourceType =
  | "market_report"
  | "website"
  | "web_article"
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

/**
 * Describes what the record is, independently of whether its source has been
 * verified. This keeps assumptions, public research, customer statements and
 * observed commercial behaviour from being presented as the same kind of proof.
 */
export type EvidenceKind =
  | "assumption"
  | "external_research"
  | "customer_statement"
  | "observed_behavior"
  | "committed_value";

export const EVIDENCE_KIND_LABELS: Record<EvidenceKind, string> = {
  assumption: "Assumption",
  external_research: "External research",
  customer_statement: "Customer statement",
  observed_behavior: "Observed behavior",
  committed_value: "Committed value",
};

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
  "web_article",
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
  web_article: "Web Article",
  uploaded_document: "Uploaded Document",
  interview: "Customer Interview",
  outreach_reply: "Outreach Reply",
  analytics_event: "Analytics Event",
  user_observation: "User Observation",
  dataset: "Dataset / Benchmark",
};

export type DataProvenanceTier = "real_observed" | "desk_research";

export const DATA_PROVENANCE_LABELS: Record<DataProvenanceTier, string> = {
  real_observed: "Real Observed",
  desk_research: "Desk Research",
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
  kind?: EvidenceKind;
  provenance?: DataProvenanceTier;
  sentimentScore?: number;
  objectionTags?: string[];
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
  kind?: EvidenceKind;
  provenance?: DataProvenanceTier;
  sentimentScore?: number;
  objectionTags?: string[];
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

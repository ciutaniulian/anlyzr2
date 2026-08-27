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

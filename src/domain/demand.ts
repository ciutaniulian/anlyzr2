export type BusinessCategory =
  | "b2b_saas"
  | "b2b_service"
  | "b2c_application"
  | "marketplace"
  | "local_business"
  | "ecommerce"
  | "developer_tool"
  | "creator_product"
  | "platform";

export interface ValidationRoute {
  category: BusinessCategory;
  label: string;
  strategy: string;
  recommendedTests: string[];
}

export interface IcpProfile {
  industries: string[];
  companySize: string;
  geography: string;
  revenueRange: string;
  technologySignals: string[];
  triggerSignals: string[];
  likelyPain: string;
  buyerRole: string;
}

export type ProspectState =
  | "discovered"
  | "qualified"
  | "rejected"
  | "needs_review"
  | "approved"
  | "contacted"
  | "replied"
  | "interested"
  | "interview"
  | "pilot"
  | "waitlist"
  | "not_interested";

export interface Contact {
  id: string;
  name: string;
  role: string;
  confidence: "low" | "medium" | "high";
}

export interface Prospect {
  id: string;
  projectId: string;
  company: string;
  website: string;
  industry: string;
  location: string;
  employeeCount: string;
  fitScore: number;
  reasonForFit: string;
  probablePain: string;
  suggestedBuyer: string;
  channel?: string;
  recipientEmail?: string | null;
  contacts: Contact[];
  state: ProspectState;
  verificationState: "synthetic" | "needs_review" | "verified" | "failed";
}

export interface Campaign {
  id: string;
  projectId: string;
  name: string;
  target: string;
  painHypothesis: string;
  valueProposition: string;
  ask: string;
  tone: "direct" | "curious" | "operator" | "technical";
  batchSize: number;
  exclusions: string[];
  status: "draft" | "ready" | "approved" | "dispatching" | "needs_review" | "failed" | "paused" | "complete";
  readyProspectIds: string[];
  needsReviewProspectIds: string[];
  rejectedProspectIds: string[];
}

export type OutreachMessageReviewState = "draft" | "needs_review" | "approved" | "rejected" | "ready";

export interface OutreachMessage {
  id: string;
  projectId?: string;
  prospectId: string;
  campaignId?: string;
  subject: string;
  body: string;
  reviewState: OutreachMessageReviewState;
  riskReason?: string;
}

export interface ReplyInsight {
  id: string;
  label:
    | "positive"
    | "negative"
    | "objection"
    | "interview_accepted"
    | "pilot_interest"
    | "wrong_person"
    | "price_concern"
    | "timing_concern";
  count: number;
  evidenceId: string;
}

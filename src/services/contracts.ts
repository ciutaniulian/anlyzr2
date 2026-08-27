import type { BusinessProject, ProjectDraft } from "../domain/project";
import type { BusinessCategory, IcpProfile } from "../domain/demand";
import type { EvidenceDimension, EvidenceStatus } from "../domain/evidence";
import type { ExperimentType, ValidationLandingPage } from "../domain/experiment";
import type { Subscription, SubscriptionTier } from "../domain/subscription";

export interface AddEvidencePayload {
  claimText: string;
  dimension: EvidenceDimension;
  summary: string;
  sourceTitle: string;
  sourceType: "market_report" | "website" | "uploaded_document" | "interview" | "outreach_reply" | "analytics_event" | "user_observation" | "dataset";
  sourcePublisher?: string;
  sourceUrl?: string;
  status: EvidenceStatus;
  strength: "weak" | "medium" | "strong";
  hypothesisId?: string;
  relationship?: "supports" | "contradicts";
}

export interface RecordExperimentPayload {
  actualOutcome: string;
  status: "complete" | "needs_review";
  interpretation: string;
  generatedClaimText?: string;
  dimension?: EvidenceDimension;
  evidenceStrength?: "weak" | "medium" | "strong";
}

export interface CreateExperimentPayload {
  hypothesisId?: string;
  type: ExperimentType;
  hypothesis: string;
  method: string;
  audience: string;
  expectedOutcome: string;
  targetMetricLabel?: string;
  targetMetricValue?: string;
}

export interface ReplyPayload {
  label: "positive" | "negative" | "objection" | "interview_accepted" | "pilot_interest" | "wrong_person" | "price_concern" | "timing_concern";
  quote?: string;
  prospectId?: string;
}

export interface LandingMetricsPayload {
  visitors: number;
  signups: number;
  claimText?: string;
  status?: EvidenceStatus;
  dimension?: EvidenceDimension;
  notes?: string;
}

export interface IProjectService {
  listProjects(): Promise<BusinessProject[]>;
  getProject(projectId: string): Promise<BusinessProject | null>;
  createProject(draft: ProjectDraft): Promise<BusinessProject>;
  runMockResearch(projectId: string): Promise<BusinessProject>;
  approveCampaign(projectId: string, campaignId: string): Promise<BusinessProject>;
  createBranch(projectId: string): Promise<BusinessProject>;
  launchMarketingExperiment(projectId: string): Promise<BusinessProject>;

  // Connected learning loop mutations
  createExperiment(projectId: string, payload: CreateExperimentPayload): Promise<BusinessProject>;
  updateIcp(projectId: string, updates: Partial<IcpProfile>): Promise<BusinessProject>;
  addEvidence(projectId: string, payload: AddEvidencePayload): Promise<BusinessProject>;
  attachEvidenceToHypothesis(projectId: string, hypothesisId: string, evidenceId: string, relationship: "supports" | "contradicts"): Promise<BusinessProject>;
  recordExperimentResult(projectId: string, experimentId: string, payload: RecordExperimentPayload): Promise<BusinessProject>;
  recordCampaignReplies(projectId: string, campaignId: string, replies: ReplyPayload[]): Promise<BusinessProject>;
  updateLandingPage(projectId: string, pageId: string, updates: Partial<ValidationLandingPage>): Promise<BusinessProject>;
  recordLandingPageMetrics(projectId: string, pageId: string, metrics: LandingMetricsPayload): Promise<BusinessProject>;
  updateValidationCategory(projectId: string, category: BusinessCategory): Promise<BusinessProject>;
}


export interface ISubscriptionService {
  getSubscription(): Promise<Subscription>;
  updateSubscription(tier: SubscriptionTier): Promise<Subscription>;
}

import type {
  AutonomousValidationGoal,
  BusinessMetric,
  BusinessProject,
  DecisionState,
  HypothesisCategory,
  HypothesisStatus,
  ProjectDraft,
  ProjectStage,
} from "../domain/project";
import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, ProspectState } from "../domain/demand";
import type { EvidenceDimension, EvidenceStatus } from "../domain/evidence";
import type { ExperimentStatus, ExperimentType, ValidationLandingPage } from "../domain/experiment";
import type { Subscription, SubscriptionTier } from "../domain/subscription";
import type { AuthSession } from "../domain/auth";

// ==========================================
// PAYLOADS FOR HYPOTHESIS WORKFLOWS
// ==========================================

export interface CreateHypothesisPayload {
  category: HypothesisCategory;
  statement: string;
  targetCustomer: string;
  unresolvedQuestion: string;
  initialStatus?: HypothesisStatus;
}

export interface UpdateHypothesisPayload {
  category?: HypothesisCategory;
  statement?: string;
  targetCustomer?: string;
  unresolvedQuestion?: string;
  status?: HypothesisStatus;
}

// ==========================================
// PAYLOADS FOR DECISION / VERDICT WORKFLOWS
// ==========================================

export interface RecordDecisionPayload {
  decision: DecisionState;
  reason: string;
  strongestSupport?: string;
  strongestContradiction?: string;
  biggestUnknown?: string;
  nextRecommendedAction?: string;
}

// ==========================================
// PAYLOADS FOR PROJECT LIFECYCLE WORKFLOWS
// ==========================================

export interface UpdateProjectPayload {
  name?: string;
  originalIdea?: string;
  targetCustomer?: string;
  stage?: ProjectStage;
}

// ==========================================
// PAYLOADS FOR BRANCH WORKFLOWS
// ==========================================

export interface CreateBranchPayload {
  name: string;
  parentBranchId?: string;
  reason: string;
  assumptionsChanged: string[];
  changedTargetCustomer?: string;
  changedValueProposition?: string;
  unresolvedQuestion?: string;
  intendedExperiment?: string;
}

export interface UpdateBranchPayload {
  name?: string;
  reason?: string;
  assumptionsChanged?: string[];
  changedTargetCustomer?: string;
  changedValueProposition?: string;
  unresolvedQuestion?: string;
  intendedExperiment?: string;
}

// ==========================================
// PAYLOADS FOR PROSPECT & OUTREACH WORKFLOWS
// ==========================================

export interface BulkUpdateProspectsPayload {
  prospectIds: string[];
  action: "approve" | "reject" | "needs_review" | "add_to_campaign";
  campaignId?: string;
}

export interface SaveOutreachMessagePayload {
  id?: string;
  prospectId: string;
  campaignId?: string;
  subject: string;
  body: string;
  reviewState: OutreachMessageReviewState;
  riskReason?: string;
}

// ==========================================
// PAYLOADS FOR EVIDENCE & RESEARCH WORKFLOWS
// ==========================================

export interface AddEvidencePayload {
  claimText: string;
  dimension: EvidenceDimension;
  summary: string;
  sourceTitle: string;
  sourceType:
    | "market_report"
    | "website"
    | "uploaded_document"
    | "interview"
    | "outreach_reply"
    | "analytics_event"
    | "user_observation"
    | "dataset";
  sourcePublisher?: string;
  sourceUrl?: string;
  status: EvidenceStatus;
  strength: "weak" | "medium" | "strong";
  hypothesisId?: string;
  relationship?: "supports" | "contradicts";
}

export interface ReplyPayload {
  label:
    | "positive"
    | "negative"
    | "objection"
    | "interview_accepted"
    | "pilot_interest"
    | "wrong_person"
    | "price_concern"
    | "timing_concern";
  quote?: string;
  prospectId?: string;
}

// ==========================================
// PAYLOADS FOR EXPERIMENT WORKFLOWS
// ==========================================

export interface CreateExperimentPayload {
  hypothesisId?: string;
  type: ExperimentType;
  hypothesis: string;
  method: string;
  audience: string;
  expectedOutcome: string;
  targetMetricLabel?: string;
  targetMetricValue?: string;
  status?: ExperimentStatus;
}

export interface UpdateExperimentPayload {
  hypothesis?: string;
  method?: string;
  audience?: string;
  expectedOutcome?: string;
  targetMetricLabel?: string;
  targetMetricValue?: string;
}

export interface RecordExperimentPayload {
  actualOutcome: string;
  status: "complete" | "needs_review";
  interpretation: string;
  generatedClaimText?: string;
  dimension?: EvidenceDimension;
  evidenceStrength?: "weak" | "medium" | "strong";
}

// ==========================================
// PAYLOADS FOR LANDING PAGES & METRICS
// ==========================================

export interface LandingMetricsPayload {
  visitors: number;
  signups: number;
  claimText?: string;
  status?: EvidenceStatus;
  dimension?: EvidenceDimension;
  notes?: string;
}

export interface PublicCtaSubmissionPayload {
  email?: string;
  name?: string;
  action: string;
  notes?: string;
}

export interface PublicValidationPageDto {
  page: ValidationLandingPage;
  projectName: string;
  targetCustomer: string;
}

export interface IPublicValidationService {
  getPage(slug: string): Promise<PublicValidationPageDto | null>;
  recordPageView(slug: string): Promise<void>;
  submitCta(slug: string, payload: PublicCtaSubmissionPayload): Promise<void>;
}

export interface CreateMarketingIterationPayload {
  headline: string;
  newHypothesis: string;
  newPositioning?: string;
  previousMessage?: string;
  valueProposition?: string;
  cta?: string;
  channel?: string;
  expectedEffect?: string;
  createExperiment?: boolean;
}

export interface StartAutonomousValidationPayload {
  goal: AutonomousValidationGoal;
  maxIterations: 1 | 3 | 5;
  constraints?: string;
}

export interface CheckoutSessionPayload {
  tier: SubscriptionTier;
  interval?: "monthly" | "yearly";
}

// ==========================================
// SERVICE INTERFACES
// ==========================================

export interface IProjectService {
  // Projects & Lifecycle
  listProjects(): Promise<BusinessProject[]>;
  getProject(projectId: string): Promise<BusinessProject | null>;
  createProject(draft: ProjectDraft): Promise<BusinessProject>;
  updateProject(projectId: string, payload: UpdateProjectPayload): Promise<BusinessProject>;
  archiveProject(projectId: string): Promise<BusinessProject>;
  restoreProject(projectId: string): Promise<BusinessProject>;
  deleteProject(projectId: string): Promise<void>;

  // Hypotheses
  createHypothesis(projectId: string, payload: CreateHypothesisPayload): Promise<BusinessProject>;
  updateHypothesis(projectId: string, hypothesisId: string, payload: UpdateHypothesisPayload): Promise<BusinessProject>;
  setCurrentHypothesis(projectId: string, hypothesisId: string): Promise<BusinessProject>;
  updateHypothesisStatus(projectId: string, hypothesisId: string, status: HypothesisStatus): Promise<BusinessProject>;

  // Decision & Provenance
  recordDecision(projectId: string, payload: RecordDecisionPayload): Promise<BusinessProject>;

  // Research & Evidence
  runMockResearch(projectId: string): Promise<BusinessProject>;
  addEvidence(projectId: string, payload: AddEvidencePayload): Promise<BusinessProject>;
  attachEvidenceToHypothesis(
    projectId: string,
    hypothesisId: string,
    evidenceId: string,
    relationship: "supports" | "contradicts"
  ): Promise<BusinessProject>;

  // Branches
  createBranch(projectId: string, payload?: CreateBranchPayload): Promise<BusinessProject>;
  updateBranch(projectId: string, branchId: string, payload: UpdateBranchPayload): Promise<BusinessProject>;
  updateBranchStatus(
    projectId: string,
    branchId: string,
    status: "active" | "testing" | "promoted" | "rejected" | "paused"
  ): Promise<BusinessProject>;
  promoteBranch(projectId: string, branchId: string): Promise<BusinessProject>;

  // Prospects & Outreach
  updateProspectState(
    projectId: string,
    prospectId: string,
    state: ProspectState,
    verificationState?: "synthetic" | "needs_review" | "verified" | "failed"
  ): Promise<BusinessProject>;
  bulkUpdateProspects(projectId: string, payload: BulkUpdateProspectsPayload): Promise<BusinessProject>;
  saveOutreachMessage(projectId: string, payload: SaveOutreachMessagePayload): Promise<BusinessProject>;
  updateOutreachMessageState(
    projectId: string,
    messageId: string,
    reviewState: OutreachMessageReviewState
  ): Promise<BusinessProject>;
  approveCampaign(projectId: string, campaignId: string): Promise<BusinessProject>;
  recordCampaignReplies(projectId: string, campaignId: string, replies: ReplyPayload[]): Promise<BusinessProject>;

  // Experiments
  createExperiment(projectId: string, payload: CreateExperimentPayload): Promise<BusinessProject>;
  updateExperiment(projectId: string, experimentId: string, updates: UpdateExperimentPayload): Promise<BusinessProject>;
  updateExperimentStatus(projectId: string, experimentId: string, status: ExperimentStatus): Promise<BusinessProject>;
  duplicateExperiment(projectId: string, experimentId: string): Promise<BusinessProject>;
  recordExperimentResult(projectId: string, experimentId: string, payload: RecordExperimentPayload): Promise<BusinessProject>;

  // Landing Pages & Hosted Verification
  updateLandingPage(projectId: string, pageId: string, updates: Partial<ValidationLandingPage>): Promise<BusinessProject>;
  publishLandingPage(projectId: string, pageId: string): Promise<BusinessProject>;
  recordLandingPageMetrics(projectId: string, pageId: string, metrics: LandingMetricsPayload): Promise<BusinessProject>;

  // ICP & Category
  updateIcp(projectId: string, updates: Partial<IcpProfile>): Promise<BusinessProject>;
  updateValidationCategory(projectId: string, category: BusinessCategory): Promise<BusinessProject>;

  // Metrics & Marketing Iterations
  recordMetric(projectId: string, metric: BusinessMetric): Promise<BusinessProject>;
  deleteMetric(projectId: string, metricLabel: string): Promise<BusinessProject>;
  launchMarketingExperiment(projectId: string, payload?: CreateMarketingIterationPayload): Promise<BusinessProject>;
  startAutonomousValidation(projectId: string, payload: StartAutonomousValidationPayload): Promise<BusinessProject>;
}

export interface IAuthService {
  login(email: string, password?: string): Promise<AuthSession>;
  register(name: string, email: string, password?: string): Promise<AuthSession>;
  logout(): Promise<void>;
  getSession(): Promise<AuthSession | null>;
}

export interface ISubscriptionService {
  getSubscription(): Promise<Subscription>;
  updateSubscription(tier: SubscriptionTier): Promise<Subscription>;
  beginCheckout(payload: CheckoutSessionPayload): Promise<{ checkoutUrl: string; sessionId: string }>;
}

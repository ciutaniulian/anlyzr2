import type {
  AnalysisContext,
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
import type { DataProvenanceTier, EvidenceDimension, EvidenceKind, EvidenceStatus } from "../domain/evidence";
import type { ExperimentStatus, ExperimentType, ValidationLandingPage } from "../domain/experiment";
import type { Subscription, SubscriptionTier } from "../domain/subscription";
import type { AuthSession } from "../domain/auth";
import type { AddCustomDomainPayload, CustomDomain, VerifyCustomDomainResponse } from "../types/customDomain";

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
  analysisContext?: Partial<AnalysisContext>;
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
  activateImmediately?: boolean;
  pivotType?: string;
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

export interface PromoteBranchPayload {
  experimentId: string;
  evidenceId: string;
}

// ==========================================
// PAYLOADS FOR PROSPECT & OUTREACH WORKFLOWS
// ==========================================

export interface CreateProspectPayload {
  name: string;
  company: string;
  role: string;
  email?: string;
  markEmailVerified?: boolean;
}

export type OutreachTone = "direct" | "consultative" | "curious";

export interface CreateCampaignPayload {
  name?: string;
  target?: string;
  painHypothesis?: string;
  valueProp?: string;
  ask?: string;
  tone?: OutreachTone;
}

export interface DraftOutreachMessagePayload {
  tone?: OutreachTone;
  campaignId?: string;
}

export interface DraftOutreachMessageResponse {
  subject: string;
  body: string;
}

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
  evidenceKind?: EvidenceKind;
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
  sentimentScore?: number;
  objectionTags?: string[];
  provenance?: DataProvenanceTier;
  simulated?: boolean;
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
  successThreshold?: number;
  failureThreshold?: number;
  minimumSampleSize?: number;
  metricUnit?: "count" | "percent";
  status?: ExperimentStatus;
}

export interface UpdateExperimentPayload {
  hypothesis?: string;
  method?: string;
  audience?: string;
  expectedOutcome?: string;
  targetMetricLabel?: string;
  targetMetricValue?: string;
  successThreshold?: number;
  failureThreshold?: number;
  minimumSampleSize?: number;
  metricUnit?: "count" | "percent";
}

export interface RecordExperimentPayload {
  actualOutcome: string;
  status: "complete" | "needs_review";
  interpretation: string;
  generatedClaimText?: string;
  dimension?: EvidenceDimension;
  evidenceStrength?: "weak" | "medium" | "strong";
  observedValue?: number;
  observedSampleSize?: number;
  resultOutcome?: "success" | "failure" | "inconclusive";
  decision?: DecisionState;
  decisionReason?: string;
  resultEvidenceKind?: EvidenceKind;
  sourceUrl?: string;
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
  category?: BusinessCategory;
  synthetic?: boolean;
}

// ==========================================
// OUTREACH CAMPAIGN DISPATCH
// ==========================================

/** Returned by POST /campaigns/{id}/dispatch — confirms queuing without blocking. */
export interface DispatchStartedResult {
  campaignId: string;
  queuedCount: number;
  status: "dispatching" | "failed";
}

/** Per-recipient delivery record from GET /campaigns/{id}/delivery-status */
export interface DeliveryLog {
  id: string;
  outreachMessageId: string;
  toEmail: string;
  status: "queued" | "sending" | "sent" | "uncertain" | "failed" | "bounced" | "opened" | "clicked";
  provider?: string;
  attemptCount: number;
  deliveredAt?: string;
  lastAttemptedAt?: string;
  errorMessage?: string;
  openCount: number;
  clickCount: number;
  confirmedNotSent?: boolean;
}

export interface ReconcileDeliveryPayload {
  outcome: "provider_confirmed_sent" | "provider_confirmed_not_sent";
  attemptCount: number;
  finalProviderReview: true;
}

export interface IPublicValidationService {
  getPage(slug: string): Promise<PublicValidationPageDto | null>;
  recordPageView(slug: string): Promise<void>;
  submitCta(slug: string, payload: PublicCtaSubmissionPayload): Promise<void>;
  resolveCustomDomain(domain: string): Promise<PublicValidationPageDto | null>;
  recordCustomDomainPageView(domain: string): Promise<void>;
  submitCustomDomainCta(domain: string, payload: PublicCtaSubmissionPayload): Promise<void>;
}

export interface ICustomDomainService {
  addDomain(projectId: string, payload: AddCustomDomainPayload): Promise<CustomDomain>;
  listDomains(projectId: string): Promise<CustomDomain[]>;
  verifyDomain(projectId: string, domainId: string): Promise<VerifyCustomDomainResponse>;
  simulateVerifyDomain(projectId: string, domainId: string): Promise<VerifyCustomDomainResponse>;
  deleteDomain(projectId: string, domainId: string): Promise<void>;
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
  runResearch(projectId: string, options?: { provider?: "synthetic" | "verified"; focus?: string; isInitialPipeline?: boolean }): Promise<BusinessProject>;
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
    status: "active" | "testing" | "rejected" | "paused"
  ): Promise<BusinessProject>;
  selectBranch(projectId: string, branchId: string): Promise<BusinessProject>;
  promoteBranch(projectId: string, branchId: string, payload: PromoteBranchPayload): Promise<BusinessProject>;

  // Prospects & Outreach
  createCampaign(projectId: string, payload?: CreateCampaignPayload): Promise<BusinessProject>;
  createProspect(projectId: string, payload: CreateProspectPayload): Promise<BusinessProject>;
  discoverProspects(projectId: string): Promise<BusinessProject>;
  updateProspectState(
    projectId: string,
    prospectId: string,
    state: ProspectState,
    verificationState?: "synthetic" | "needs_review" | "verified" | "failed",
    recipientEmail?: string
  ): Promise<BusinessProject>;
  bulkUpdateProspects(projectId: string, payload: BulkUpdateProspectsPayload): Promise<BusinessProject>;
  draftOutreachMessage(
    projectId: string,
    prospectId: string,
    payload?: DraftOutreachMessagePayload
  ): Promise<DraftOutreachMessageResponse>;
  saveOutreachMessage(projectId: string, payload: SaveOutreachMessagePayload): Promise<BusinessProject>;
  updateOutreachMessageState(
    projectId: string,
    messageId: string,
    reviewState: OutreachMessageReviewState
  ): Promise<BusinessProject>;
  approveCampaign(projectId: string, campaignId: string): Promise<BusinessProject>;
  recordCampaignReplies(projectId: string, campaignId: string, replies: ReplyPayload[]): Promise<BusinessProject>;
  synthesizeReplies(projectId: string): Promise<BusinessProject>;
  dispatchCampaign(projectId: string, campaignId: string): Promise<DispatchStartedResult>;
  getCampaignDeliveryStatus(projectId: string, campaignId: string): Promise<DeliveryLog[]>;
  reconcileCampaignDelivery(projectId: string, campaignId: string, deliveryId: string, payload: ReconcileDeliveryPayload): Promise<void>;
  retryCampaignDelivery(projectId: string, campaignId: string, deliveryId: string, attemptCount: number): Promise<void>;

  // Experiments
  createExperiment(projectId: string, payload: CreateExperimentPayload): Promise<BusinessProject>;
  updateExperiment(projectId: string, experimentId: string, updates: UpdateExperimentPayload): Promise<BusinessProject>;
  updateExperimentStatus(projectId: string, experimentId: string, status: ExperimentStatus): Promise<BusinessProject>;
  duplicateExperiment(projectId: string, experimentId: string): Promise<BusinessProject>;
  recordExperimentResult(projectId: string, experimentId: string, payload: RecordExperimentPayload): Promise<BusinessProject>;

  // Landing Pages & Hosted Verification
  updateLandingPage(projectId: string, pageId: string, updates: Partial<ValidationLandingPage>): Promise<BusinessProject>;
  publishLandingPage(projectId: string, pageId: string): Promise<BusinessProject>;
  unpublishLandingPage(projectId: string, pageId: string): Promise<BusinessProject>;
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

export interface McpDeviceChallengeInfo {
  userCode: string;
  clientName?: string;
  requestedScopes: string[];
  status?: "pending" | "approved" | "denied" | "redeemed" | "expired";
  expiresAt?: string;
}

export interface McpDeviceApprovalPayload {
  userCode: string;
  approved: boolean;
  decision?: "approve" | "deny";
}

export interface McpDeviceApprovalResult {
  status: "approved" | "denied";
  userCode?: string;
  message?: string;
}

export interface IAuthService {
  login(email: string, password: string): Promise<AuthSession>;
  register(name: string, email: string, password: string): Promise<AuthSession>;
  forgotPassword(email: string): Promise<{ message: string; success: boolean }>;
  resetPassword(token: string, password: string): Promise<{ message: string; success: boolean }>;
  logout(): Promise<void>;
  getSession(): Promise<AuthSession | null>;
  listApiKeys(): Promise<ApiKeyMetadata[]>;
  createApiKey(payload: { name: string; scopes: string[]; expiresAt?: string }): Promise<IssuedApiKey>;
  revokeApiKey(id: string): Promise<void>;
  getMcpDeviceChallenge?(userCode: string): Promise<McpDeviceChallengeInfo | null>;
  approveMcpDeviceChallenge?(payload: McpDeviceApprovalPayload): Promise<McpDeviceApprovalResult>;
}

export interface ApiKeyMetadata {
  id: string;
  name: string;
  scopes: string[];
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
}

export interface IssuedApiKey extends ApiKeyMetadata {
  apiKey: string;
}

export interface ISubscriptionService {
  getSubscription(): Promise<Subscription>;
  updateSubscription(tier: SubscriptionTier): Promise<Subscription>;
  beginCheckout(payload: CheckoutSessionPayload): Promise<{ checkoutUrl: string; sessionId: string }>;
  openCustomerPortal(): Promise<{ portalUrl: string }>;
}

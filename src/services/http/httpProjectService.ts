import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, ProspectState } from "../../domain/demand";
import type { ExperimentStatus, ValidationLandingPage } from "../../domain/experiment";
import type { BusinessMetric, BusinessProject, HypothesisStatus, ProjectDraft } from "../../domain/project";
import { normalizeProject } from "../../domain/projectNormalization";
import type {
  AddEvidencePayload,
  BulkUpdateProspectsPayload,
  CreateBranchPayload,
  CreateCampaignPayload,
  CreateExperimentPayload,
  CreateHypothesisPayload,
  CreateMarketingIterationPayload,
  CreateProspectPayload,
  DraftOutreachMessagePayload,
  DraftOutreachMessageResponse,
  IProjectService,
  LandingMetricsPayload,
  RecordDecisionPayload,
  RecordExperimentPayload,
  PromoteBranchPayload,
  ReplyPayload,
  SaveOutreachMessagePayload,
  StartAutonomousValidationPayload,
  UpdateBranchPayload,
  UpdateExperimentPayload,
  UpdateHypothesisPayload,
  UpdateProjectPayload,
} from "../contracts";
import { HttpError, httpFetch } from "./httpClient";

async function fetchProject(url: string, init?: RequestInit): Promise<BusinessProject> {
  const raw = await httpFetch<BusinessProject>(url, init);
  return normalizeProject(raw);
}

export class HttpProjectService implements IProjectService {
  // Projects & Lifecycle
  async listProjects(): Promise<BusinessProject[]> {
    const list = await httpFetch<BusinessProject[]>("/api/projects");
    return Array.isArray(list) ? list.map(normalizeProject) : [];
  }

  async getProject(projectId: string): Promise<BusinessProject | null> {
    try {
      const raw = await httpFetch<BusinessProject>(`/api/projects/${projectId}`);
      return raw ? normalizeProject(raw) : null;
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return null;
      throw error;
    }
  }

  async createProject(draft: ProjectDraft): Promise<BusinessProject> {
    return fetchProject("/api/projects", {
      method: "POST",
      body: JSON.stringify(draft),
    });
  }

  async updateProject(projectId: string, payload: UpdateProjectPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async archiveProject(projectId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/archive`, {
      method: "POST",
    });
  }

  async restoreProject(projectId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/restore`, {
      method: "POST",
    });
  }

  async deleteProject(projectId: string): Promise<void> {
    await httpFetch<void>(`/api/projects/${projectId}`, {
      method: "DELETE",
    });
  }

  // Hypotheses
  async createHypothesis(projectId: string, payload: CreateHypothesisPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/hypotheses`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateHypothesis(projectId: string, hypothesisId: string, payload: UpdateHypothesisPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/hypotheses/${hypothesisId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async setCurrentHypothesis(projectId: string, hypothesisId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/hypotheses/${hypothesisId}/set-current`, {
      method: "POST",
    });
  }

  async updateHypothesisStatus(projectId: string, hypothesisId: string, status: HypothesisStatus): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/hypotheses/${hypothesisId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  // Decision
  async recordDecision(projectId: string, payload: RecordDecisionPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/decision`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // Research & Evidence
  async runResearch(
    projectId: string,
    options?: { provider?: "synthetic" | "verified"; focus?: string; isInitialPipeline?: boolean }
  ): Promise<BusinessProject> {
    const body = options ? { provider: options.provider, focus: options.focus } : {};
    return fetchProject(`/api/projects/${projectId}/research`, {
      method: "POST",
      body: JSON.stringify(body),
    });
  }

  async addEvidence(projectId: string, payload: AddEvidencePayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/evidence`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async attachEvidenceToHypothesis(
    projectId: string,
    hypothesisId: string,
    evidenceId: string,
    relationship: "supports" | "contradicts"
  ): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/evidence/${evidenceId}/attach`, {
      method: "POST",
      body: JSON.stringify({ hypothesisId, relationship }),
    });
  }

  // Branches
  async createBranch(projectId: string, payload?: CreateBranchPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/branches`, {
      method: "POST",
      body: JSON.stringify(payload || { name: "New Pivot Branch", reason: "Testing customer segment" }),
    });
  }

  async updateBranch(projectId: string, branchId: string, payload: UpdateBranchPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/branches/${branchId}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  }

  async updateBranchStatus(
    projectId: string,
    branchId: string,
    status: "active" | "testing" | "rejected" | "paused"
  ): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/branches/${branchId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  async selectBranch(projectId: string, branchId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/branches/${branchId}/select`, {
      method: "POST",
      body: JSON.stringify({}),
    });
  }

  async promoteBranch(projectId: string, branchId: string, payload: PromoteBranchPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/branches/${branchId}/promote`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // Prospects & Outreach
  async createCampaign(projectId: string, payload?: CreateCampaignPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/campaigns`, {
      method: "POST",
      body: JSON.stringify(payload ?? {}),
    });
  }

  async createProspect(projectId: string, payload: CreateProspectPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/prospects`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async discoverProspects(projectId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/prospects/discover`, {
      method: "POST",
    });
  }

  async updateProspectState(
    projectId: string,
    prospectId: string,
    state: ProspectState,
    verificationState?: "synthetic" | "needs_review" | "verified" | "failed",
    recipientEmail?: string
  ): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/prospects/${prospectId}`, {
      method: "PATCH",
      body: JSON.stringify({ state, verificationState, recipientEmail }),
    });
  }

  async bulkUpdateProspects(projectId: string, payload: BulkUpdateProspectsPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/prospects/bulk`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async draftOutreachMessage(
    projectId: string,
    prospectId: string,
    payload?: DraftOutreachMessagePayload
  ): Promise<DraftOutreachMessageResponse> {
    return httpFetch<DraftOutreachMessageResponse>(
      `/api/projects/${projectId}/prospects/${prospectId}/draft-message`,
      {
        method: "POST",
        body: JSON.stringify(payload ?? {}),
      }
    );
  }

  async saveOutreachMessage(projectId: string, payload: SaveOutreachMessagePayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/outreach-messages`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateOutreachMessageState(
    projectId: string,
    messageId: string,
    reviewState: OutreachMessageReviewState
  ): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/outreach-messages/${messageId}`, {
      method: "PATCH",
      body: JSON.stringify({ reviewState }),
    });
  }

  async approveCampaign(projectId: string, campaignId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/campaigns/${campaignId}/approve`, {
      method: "POST",
    });
  }

  async recordCampaignReplies(projectId: string, campaignId: string, replies: ReplyPayload[]): Promise<BusinessProject> {
    const targetCampaignId = campaignId?.trim() || "campaign-primary";
    return fetchProject(`/api/projects/${projectId}/campaigns/${encodeURIComponent(targetCampaignId)}/replies`, {
      method: "POST",
      body: JSON.stringify({ replies }),
    });
  }

  async synthesizeReplies(projectId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/reply-synthesis`, { method: "POST" });
  }

  // Experiments
  async createExperiment(projectId: string, payload: CreateExperimentPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/experiments`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  async updateExperiment(projectId: string, experimentId: string, updates: UpdateExperimentPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/experiments/${experimentId}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
  }

  async updateExperimentStatus(projectId: string, experimentId: string, status: ExperimentStatus): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/experiments/${experimentId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  }

  async duplicateExperiment(projectId: string, experimentId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/experiments/${experimentId}/duplicate`, {
      method: "POST",
    });
  }

  async recordExperimentResult(projectId: string, experimentId: string, payload: RecordExperimentPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/experiments/${experimentId}/record-result`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // Landing Pages & Hosted Verification
  async updateLandingPage(projectId: string, pageId: string, updates: Partial<ValidationLandingPage>): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/landing-pages/${pageId}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
  }

  async publishLandingPage(projectId: string, pageId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/landing-pages/${pageId}/publish`, {
      method: "POST",
    });
  }

  async unpublishLandingPage(projectId: string, pageId: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/landing-pages/${pageId}/unpublish`, {
      method: "POST",
    });
  }

  async recordLandingPageMetrics(projectId: string, pageId: string, metrics: LandingMetricsPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/landing-pages/${pageId}/metrics`, {
      method: "POST",
      body: JSON.stringify(metrics),
    });
  }

  // ICP & Category
  async updateIcp(projectId: string, updates: Partial<IcpProfile>): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/icp`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
  }

  async updateValidationCategory(projectId: string, category: BusinessCategory): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/category`, {
      method: "PATCH",
      body: JSON.stringify({ category }),
    });
  }

  // Metrics & Marketing Iterations
  async recordMetric(projectId: string, metric: BusinessMetric): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/metrics`, {
      method: "POST",
      body: JSON.stringify(metric),
    });
  }

  async deleteMetric(projectId: string, metricLabel: string): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/metrics?label=${encodeURIComponent(metricLabel)}`, {
      method: "DELETE",
    });
  }

  async launchMarketingExperiment(projectId: string, payload?: CreateMarketingIterationPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/marketing-iterations`, {
      method: "POST",
      body: JSON.stringify(payload || {}),
    });
  }

  async startAutonomousValidation(projectId: string, payload: StartAutonomousValidationPayload): Promise<BusinessProject> {
    return fetchProject(`/api/projects/${projectId}/autonomous/start`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  // Campaign Dispatch
  async dispatchCampaign(projectId: string, campaignId: string): Promise<import("../contracts").DispatchStartedResult> {
    return httpFetch<import("../contracts").DispatchStartedResult>(
      `/api/projects/${projectId}/campaigns/${campaignId}/dispatch`,
      { method: "POST" }
    );
  }

  async getCampaignDeliveryStatus(projectId: string, campaignId: string): Promise<import("../contracts").DeliveryLog[]> {
    return httpFetch<import("../contracts").DeliveryLog[]>(
      `/api/projects/${projectId}/campaigns/${campaignId}/delivery-status`
    );
  }

  async reconcileCampaignDelivery(projectId: string, campaignId: string, deliveryId: string, payload: import("../contracts").ReconcileDeliveryPayload): Promise<void> {
    return httpFetch<void>(`/api/projects/${projectId}/campaigns/${campaignId}/deliveries/${deliveryId}/reconcile`, {
      method: "POST", body: JSON.stringify(payload),
    });
  }

  async retryCampaignDelivery(projectId: string, campaignId: string, deliveryId: string, attemptCount: number): Promise<void> {
    return httpFetch<void>(`/api/projects/${projectId}/campaigns/${campaignId}/deliveries/${deliveryId}/retry`, {
      method: "POST", body: JSON.stringify({ attemptCount }),
    });
  }
}

export const httpProjectService: IProjectService = new HttpProjectService();

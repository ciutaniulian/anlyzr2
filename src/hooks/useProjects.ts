import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { BusinessMetric, BusinessProject, HypothesisStatus, ProjectDraft } from "../domain/project";
import { normalizeProject } from "../domain/projectNormalization";
import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, ProspectState } from "../domain/demand";
import type { ExperimentStatus, ValidationLandingPage } from "../domain/experiment";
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
} from "../services/contracts";
import { activeProjectService } from "../services/serviceFactory";

export function useProjects(enabled = true) {
  const [projects, setProjects] = useState<BusinessProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const refreshGeneration = useRef(0);
  const projectsRef = useRef<BusinessProject[]>([]);
  useEffect(() => {
    projectsRef.current = projects;
  }, [projects]);

  const clear = useCallback(() => {
    generation.current += 1;
    refreshGeneration.current += 1;
    projectsRef.current = [];
    setProjects([]);
    setError(null);
    setIsLoading(false);
    setIsWorking(false);
  }, []);

  const refresh = useCallback(async (silent?: boolean) => {
    const requestGeneration = ++refreshGeneration.current;
    const accountGeneration = generation.current;
    if (projectsRef.current.length === 0 && !silent) {
      setIsLoading(true);
    }
    setError(null);
    try {
      const loaded = await activeProjectService.listProjects();
      if (requestGeneration === refreshGeneration.current && accountGeneration === generation.current) {
        const normalized = Array.isArray(loaded) ? loaded.map(normalizeProject) : [];
        projectsRef.current = normalized;
        setProjects(normalized);
      }
    } catch (caught) {
      if (requestGeneration === refreshGeneration.current && accountGeneration === generation.current) {
        setError(caught instanceof Error ? caught.message : "Could not load projects.");
      }
    } finally {
      if (requestGeneration === refreshGeneration.current && accountGeneration === generation.current) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (enabled) void refresh();
    else clear();
  }, [enabled, refresh, clear]);

  const byId = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  async function perform(action: () => Promise<BusinessProject>) {
    const actionGeneration = generation.current;
    setIsWorking(true);
    setError(null);
    try {
      const updated = await action();
      if (actionGeneration === generation.current) {
        setProjects((items) => {
          const normalized = normalizeProject(updated);
          const exists = items.some((item) => item.id === normalized.id);
          const next = exists ? items.map((item) => (item.id === normalized.id ? normalized : item)) : [normalized, ...items];
          projectsRef.current = next;
          return next;
        });
      }
      return updated;
    } catch (caught) {
      if (actionGeneration === generation.current) setError(caught instanceof Error ? caught.message : "Action failed.");
      throw caught;
    } finally {
      if (actionGeneration === generation.current) setIsWorking(false);
    }
  }

  return {
    projects,
    byId,
    isLoading,
    isWorking,
    error,
    refresh,
    clear,

    // Project lifecycle
    create: (draft: ProjectDraft) => perform(() => activeProjectService.createProject(draft)),
    updateProject: (projectId: string, payload: UpdateProjectPayload) =>
      perform(() => activeProjectService.updateProject(projectId, payload)),
    archiveProject: (projectId: string) => perform(() => activeProjectService.archiveProject(projectId)),
    restoreProject: (projectId: string) => perform(() => activeProjectService.restoreProject(projectId)),
    deleteProject: async (projectId: string) => {
      const actionGeneration = generation.current;
      setIsWorking(true);
      setError(null);
      try {
        await activeProjectService.deleteProject(projectId);
        if (actionGeneration === generation.current) setProjects((items) => items.filter((p) => p.id !== projectId));
      } finally {
        if (actionGeneration === generation.current) setIsWorking(false);
      }
    },

    // Hypotheses
    createHypothesis: (projectId: string, payload: CreateHypothesisPayload) =>
      perform(() => activeProjectService.createHypothesis(projectId, payload)),
    updateHypothesis: (projectId: string, hypothesisId: string, payload: UpdateHypothesisPayload) =>
      perform(() => activeProjectService.updateHypothesis(projectId, hypothesisId, payload)),
    setCurrentHypothesis: (projectId: string, hypothesisId: string) =>
      perform(() => activeProjectService.setCurrentHypothesis(projectId, hypothesisId)),
    updateHypothesisStatus: (projectId: string, hypothesisId: string, status: HypothesisStatus) =>
      perform(() => activeProjectService.updateHypothesisStatus(projectId, hypothesisId, status)),

    // Decisions
    recordDecision: (projectId: string, payload: RecordDecisionPayload) =>
      perform(() => activeProjectService.recordDecision(projectId, payload)),

    // Research & Evidence
    runResearch: (projectId: string, options?: { provider?: "synthetic" | "verified"; focus?: string; isInitialPipeline?: boolean }) =>
      perform(() => activeProjectService.runResearch(projectId, options)),
    addEvidence: (projectId: string, payload: AddEvidencePayload) => perform(() => activeProjectService.addEvidence(projectId, payload)),
    attachEvidenceToHypothesis: (
      projectId: string,
      hypothesisId: string,
      evidenceId: string,
      relationship: "supports" | "contradicts"
    ) => perform(() => activeProjectService.attachEvidenceToHypothesis(projectId, hypothesisId, evidenceId, relationship)),

    // Branches
    createBranch: (projectId: string, payload?: CreateBranchPayload) =>
      perform(() => activeProjectService.createBranch(projectId, payload)),
    updateBranch: (projectId: string, branchId: string, payload: UpdateBranchPayload) =>
      perform(() => activeProjectService.updateBranch(projectId, branchId, payload)),
    updateBranchStatus: (
      projectId: string,
      branchId: string,
      status: "active" | "testing" | "rejected" | "paused"
    ) => perform(() => activeProjectService.updateBranchStatus(projectId, branchId, status)),
    selectBranch: (projectId: string, branchId: string) =>
      perform(() => activeProjectService.selectBranch(projectId, branchId)),
    promoteBranch: (projectId: string, branchId: string, payload: PromoteBranchPayload) =>
      perform(() => activeProjectService.promoteBranch(projectId, branchId, payload)),

    // Prospects & Outreach
    createCampaign: (projectId: string, payload?: CreateCampaignPayload) =>
      perform(() => activeProjectService.createCampaign(projectId, payload)),
    createProspect: (projectId: string, payload: CreateProspectPayload) =>
      perform(() => activeProjectService.createProspect(projectId, payload)),
    discoverProspects: (projectId: string) =>
      perform(() => activeProjectService.discoverProspects(projectId)),
    updateProspectState: (
      projectId: string,
      prospectId: string,
      state: ProspectState,
      verificationState?: "synthetic" | "needs_review" | "verified" | "failed",
      recipientEmail?: string
    ) => perform(() => activeProjectService.updateProspectState(projectId, prospectId, state, verificationState, recipientEmail)),
    bulkUpdateProspects: (projectId: string, payload: BulkUpdateProspectsPayload) =>
      perform(() => activeProjectService.bulkUpdateProspects(projectId, payload)),
    draftOutreachMessage: (
      projectId: string,
      prospectId: string,
      payload?: DraftOutreachMessagePayload
    ) => activeProjectService.draftOutreachMessage(projectId, prospectId, payload),
    saveOutreachMessage: (projectId: string, payload: SaveOutreachMessagePayload) =>
      perform(() => activeProjectService.saveOutreachMessage(projectId, payload)),
    updateOutreachMessageState: (
      projectId: string,
      messageId: string,
      reviewState: OutreachMessageReviewState
    ) => perform(() => activeProjectService.updateOutreachMessageState(projectId, messageId, reviewState)),
    approveCampaign: (projectId: string, campaignId: string) =>
      perform(() => activeProjectService.approveCampaign(projectId, campaignId)),
    recordCampaignReplies: (projectId: string, campaignId: string, replies: ReplyPayload[]) =>
      perform(() => activeProjectService.recordCampaignReplies(projectId, campaignId, replies)),
    synthesizeReplies: (projectId: string) => perform(() => activeProjectService.synthesizeReplies(projectId)),
    dispatchCampaign: (projectId: string, campaignId: string) =>
      activeProjectService.dispatchCampaign(projectId, campaignId),
    reconcileCampaignDelivery: activeProjectService.reconcileCampaignDelivery.bind(activeProjectService),
    retryCampaignDelivery: activeProjectService.retryCampaignDelivery.bind(activeProjectService),
    getCampaignDeliveryStatus: (projectId: string, campaignId: string) =>
      activeProjectService.getCampaignDeliveryStatus(projectId, campaignId),

    // Experiments
    createExperiment: (projectId: string, payload: CreateExperimentPayload) =>
      perform(() => activeProjectService.createExperiment(projectId, payload)),
    updateExperiment: (projectId: string, experimentId: string, updates: UpdateExperimentPayload) =>
      perform(() => activeProjectService.updateExperiment(projectId, experimentId, updates)),
    updateExperimentStatus: (projectId: string, experimentId: string, status: ExperimentStatus) =>
      perform(() => activeProjectService.updateExperimentStatus(projectId, experimentId, status)),
    duplicateExperiment: (projectId: string, experimentId: string) =>
      perform(() => activeProjectService.duplicateExperiment(projectId, experimentId)),
    recordExperimentResult: (projectId: string, experimentId: string, payload: RecordExperimentPayload) =>
      perform(() => activeProjectService.recordExperimentResult(projectId, experimentId, payload)),

    // Landing Pages & Hosted Verification
    updateLandingPage: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) =>
      perform(() => activeProjectService.updateLandingPage(projectId, pageId, updates)),
    publishLandingPage: (projectId: string, pageId: string) =>
      perform(() => activeProjectService.publishLandingPage(projectId, pageId)),
    unpublishLandingPage: (projectId: string, pageId: string) =>
      perform(() => activeProjectService.unpublishLandingPage(projectId, pageId)),
    recordLandingPageMetrics: (projectId: string, pageId: string, metrics: LandingMetricsPayload) =>
      perform(() => activeProjectService.recordLandingPageMetrics(projectId, pageId, metrics)),

    // ICP & Category
    updateIcp: (projectId: string, updates: Partial<IcpProfile>) =>
      perform(() => activeProjectService.updateIcp(projectId, updates)),
    updateValidationCategory: (projectId: string, category: BusinessCategory) =>
      perform(() => activeProjectService.updateValidationCategory(projectId, category)),

    // Metrics & Marketing
    recordMetric: (projectId: string, metric: BusinessMetric) =>
      perform(() => activeProjectService.recordMetric(projectId, metric)),
    deleteMetric: (projectId: string, metricLabel: string) =>
      perform(() => activeProjectService.deleteMetric(projectId, metricLabel)),
    launchMarketingExperiment: (projectId: string, payload?: CreateMarketingIterationPayload) =>
      perform(() => activeProjectService.launchMarketingExperiment(projectId, payload)),
    startAutonomousValidation: (projectId: string, payload: StartAutonomousValidationPayload) =>
      perform(() => activeProjectService.startAutonomousValidation(projectId, payload)),

    reset: async () => {
      await refresh();
    },
  };
}

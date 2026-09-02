import { useCallback, useEffect, useMemo, useState } from "react";
import type { BusinessMetric, BusinessProject, HypothesisStatus, ProjectDraft } from "../domain/project";
import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, ProspectState } from "../domain/demand";
import type { ExperimentStatus, ValidationLandingPage } from "../domain/experiment";
import type {
  AddEvidencePayload,
  BulkUpdateProspectsPayload,
  CreateBranchPayload,
  CreateExperimentPayload,
  CreateHypothesisPayload,
  CreateMarketingIterationPayload,
  LandingMetricsPayload,
  RecordDecisionPayload,
  RecordExperimentPayload,
  ReplyPayload,
  SaveOutreachMessagePayload,
  StartAutonomousValidationPayload,
  UpdateBranchPayload,
  UpdateExperimentPayload,
  UpdateHypothesisPayload,
  UpdateProjectPayload,
} from "../services/contracts";
import { activeProjectService } from "../services/serviceFactory";

export function useProjects() {
  const [projects, setProjects] = useState<BusinessProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setProjects(await activeProjectService.listProjects());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load projects.");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const byId = useMemo(() => new Map(projects.map((project) => [project.id, project])), [projects]);

  async function perform(action: () => Promise<BusinessProject>) {
    setIsWorking(true);
    setError(null);
    try {
      const updated = await action();
      setProjects((items) => {
        const exists = items.some((item) => item.id === updated.id);
        return exists ? items.map((item) => (item.id === updated.id ? updated : item)) : [updated, ...items];
      });
      return updated;
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Action failed.");
      throw caught;
    } finally {
      setIsWorking(false);
    }
  }

  return {
    projects,
    byId,
    isLoading,
    isWorking,
    error,
    refresh,

    // Project lifecycle
    create: (draft: ProjectDraft) => perform(() => activeProjectService.createProject(draft)),
    updateProject: (projectId: string, payload: UpdateProjectPayload) =>
      perform(() => activeProjectService.updateProject(projectId, payload)),
    archiveProject: (projectId: string) => perform(() => activeProjectService.archiveProject(projectId)),
    restoreProject: (projectId: string) => perform(() => activeProjectService.restoreProject(projectId)),
    deleteProject: async (projectId: string) => {
      setIsWorking(true);
      setError(null);
      try {
        await activeProjectService.deleteProject(projectId);
        setProjects((items) => items.filter((p) => p.id !== projectId));
      } finally {
        setIsWorking(false);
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
    runResearch: (projectId: string) => perform(() => activeProjectService.runMockResearch(projectId)),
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
      status: "active" | "testing" | "promoted" | "rejected" | "paused"
    ) => perform(() => activeProjectService.updateBranchStatus(projectId, branchId, status)),
    promoteBranch: (projectId: string, branchId: string) => perform(() => activeProjectService.promoteBranch(projectId, branchId)),

    // Prospects & Outreach
    updateProspectState: (
      projectId: string,
      prospectId: string,
      state: ProspectState,
      verificationState?: "synthetic" | "needs_review" | "verified" | "failed"
    ) => perform(() => activeProjectService.updateProspectState(projectId, prospectId, state, verificationState)),
    bulkUpdateProspects: (projectId: string, payload: BulkUpdateProspectsPayload) =>
      perform(() => activeProjectService.bulkUpdateProspects(projectId, payload)),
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

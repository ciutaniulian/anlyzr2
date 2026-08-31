import { useCallback, useEffect, useMemo, useState } from "react";
import type { BusinessMetric, BusinessProject, HypothesisStatus, ProjectDraft } from "../domain/project";
import type { BusinessCategory, IcpProfile, OutreachMessageReviewState, ProspectState } from "../domain/demand";
import type { Experiment, ExperimentStatus, ValidationLandingPage } from "../domain/experiment";
import type {
  AddEvidencePayload,
  BulkUpdateProspectsPayload,
  CreateBranchPayload,
  CreateExperimentPayload,
  CreateHypothesisPayload,
  CreateMarketingIterationPayload,
  LandingMetricsPayload,
  PublicCtaSubmissionPayload,
  RecordDecisionPayload,
  RecordExperimentPayload,
  ReplyPayload,
  SaveOutreachMessagePayload,
  StartAutonomousValidationPayload,
  UpdateBranchPayload,
  UpdateHypothesisPayload,
  UpdateProjectPayload,
} from "../services/contracts";
import {
  addEvidence,
  approveCampaign,
  archiveProject,
  attachEvidenceToHypothesis,
  bulkUpdateProspects,
  createBranch,
  createExperiment,
  createHypothesis,
  createProject,
  deleteMetric,
  deleteProject,
  duplicateExperiment,
  launchMarketingExperiment,
  listProjects,
  promoteBranch,
  publishLandingPage,
  recordCampaignReplies,
  recordDecision,
  recordExperimentResult,
  recordLandingPageMetrics,
  recordMetric,
  recordPublicCtaSubmission,
  recordPublicPageView,
  resetMockState,
  restoreProject,
  runMockResearch,
  saveOutreachMessage,
  setCurrentHypothesis,
  startAutonomousValidation,
  updateBranch,
  updateBranchStatus,
  updateExperiment,
  updateExperimentStatus,
  updateHypothesis,
  updateHypothesisStatus,
  updateIcp,
  updateLandingPage,
  updateOutreachMessageState,
  updateProject,
  updateProspectState,
  updateValidationCategory,
} from "../services/mock/projectService";

export function useProjects() {
  const [projects, setProjects] = useState<BusinessProject[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isWorking, setIsWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      setProjects(await listProjects());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load mock projects.");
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
      setError(caught instanceof Error ? caught.message : "Mock action failed.");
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
    create: (draft: ProjectDraft) => perform(() => createProject(draft)),
    updateProject: (projectId: string, payload: UpdateProjectPayload) =>
      perform(() => updateProject(projectId, payload)),
    archiveProject: (projectId: string) => perform(() => archiveProject(projectId)),
    restoreProject: (projectId: string) => perform(() => restoreProject(projectId)),
    deleteProject: async (projectId: string) => {
      setIsWorking(true);
      setError(null);
      try {
        await deleteProject(projectId);
        setProjects((items) => items.filter((p) => p.id !== projectId));
      } finally {
        setIsWorking(false);
      }
    },

    // Hypotheses
    createHypothesis: (projectId: string, payload: CreateHypothesisPayload) =>
      perform(() => createHypothesis(projectId, payload)),
    updateHypothesis: (projectId: string, hypothesisId: string, payload: UpdateHypothesisPayload) =>
      perform(() => updateHypothesis(projectId, hypothesisId, payload)),
    setCurrentHypothesis: (projectId: string, hypothesisId: string) =>
      perform(() => setCurrentHypothesis(projectId, hypothesisId)),
    updateHypothesisStatus: (projectId: string, hypothesisId: string, status: HypothesisStatus) =>
      perform(() => updateHypothesisStatus(projectId, hypothesisId, status)),

    // Decisions
    recordDecision: (projectId: string, payload: RecordDecisionPayload) =>
      perform(() => recordDecision(projectId, payload)),

    // Research & Evidence
    runResearch: (projectId: string) => perform(() => runMockResearch(projectId)),
    addEvidence: (projectId: string, payload: AddEvidencePayload) => perform(() => addEvidence(projectId, payload)),
    attachEvidenceToHypothesis: (
      projectId: string,
      hypothesisId: string,
      evidenceId: string,
      relationship: "supports" | "contradicts"
    ) => perform(() => attachEvidenceToHypothesis(projectId, hypothesisId, evidenceId, relationship)),

    // Branches
    createBranch: (projectId: string, payload?: CreateBranchPayload) =>
      perform(() => createBranch(projectId, payload)),
    updateBranch: (projectId: string, branchId: string, payload: UpdateBranchPayload) =>
      perform(() => updateBranch(projectId, branchId, payload)),
    updateBranchStatus: (
      projectId: string,
      branchId: string,
      status: "active" | "testing" | "promoted" | "rejected" | "paused"
    ) => perform(() => updateBranchStatus(projectId, branchId, status)),
    promoteBranch: (projectId: string, branchId: string) => perform(() => promoteBranch(projectId, branchId)),

    // Prospects & Outreach
    updateProspectState: (
      projectId: string,
      prospectId: string,
      state: ProspectState,
      verificationState?: "synthetic" | "needs_review" | "verified" | "failed"
    ) => perform(() => updateProspectState(projectId, prospectId, state, verificationState)),
    bulkUpdateProspects: (projectId: string, payload: BulkUpdateProspectsPayload) =>
      perform(() => bulkUpdateProspects(projectId, payload)),
    saveOutreachMessage: (projectId: string, payload: SaveOutreachMessagePayload) =>
      perform(() => saveOutreachMessage(projectId, payload)),
    updateOutreachMessageState: (
      projectId: string,
      messageId: string,
      reviewState: OutreachMessageReviewState
    ) => perform(() => updateOutreachMessageState(projectId, messageId, reviewState)),
    approveCampaign: (projectId: string, campaignId: string) =>
      perform(() => approveCampaign(projectId, campaignId)),
    recordCampaignReplies: (projectId: string, campaignId: string, replies: ReplyPayload[]) =>
      perform(() => recordCampaignReplies(projectId, campaignId, replies)),

    // Experiments
    createExperiment: (projectId: string, payload: CreateExperimentPayload) =>
      perform(() => createExperiment(projectId, payload)),
    updateExperiment: (projectId: string, experimentId: string, updates: Partial<Experiment>) =>
      perform(() => updateExperiment(projectId, experimentId, updates)),
    updateExperimentStatus: (projectId: string, experimentId: string, status: ExperimentStatus) =>
      perform(() => updateExperimentStatus(projectId, experimentId, status)),
    duplicateExperiment: (projectId: string, experimentId: string) =>
      perform(() => duplicateExperiment(projectId, experimentId)),
    recordExperimentResult: (projectId: string, experimentId: string, payload: RecordExperimentPayload) =>
      perform(() => recordExperimentResult(projectId, experimentId, payload)),

    // Landing Pages & Public
    updateLandingPage: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) =>
      perform(() => updateLandingPage(projectId, pageId, updates)),
    publishLandingPage: (projectId: string, pageId: string) =>
      perform(() => publishLandingPage(projectId, pageId)),
    recordLandingPageMetrics: (projectId: string, pageId: string, metrics: LandingMetricsPayload) =>
      perform(() => recordLandingPageMetrics(projectId, pageId, metrics)),
    recordPublicPageView: (projectId: string, pageId: string) =>
      perform(() => recordPublicPageView(projectId, pageId)),
    recordPublicCtaSubmission: (projectId: string, pageId: string, payload: PublicCtaSubmissionPayload) =>
      perform(() => recordPublicCtaSubmission(projectId, pageId, payload)),

    // ICP & Category
    updateIcp: (projectId: string, updates: Partial<IcpProfile>) =>
      perform(() => updateIcp(projectId, updates)),
    updateValidationCategory: (projectId: string, category: BusinessCategory) =>
      perform(() => updateValidationCategory(projectId, category)),

    // Metrics & Marketing
    recordMetric: (projectId: string, metric: BusinessMetric) =>
      perform(() => recordMetric(projectId, metric)),
    deleteMetric: (projectId: string, metricLabel: string) =>
      perform(() => deleteMetric(projectId, metricLabel)),
    launchMarketingExperiment: (projectId: string, payload?: CreateMarketingIterationPayload) =>
      perform(() => launchMarketingExperiment(projectId, payload)),
    startAutonomousValidation: (projectId: string, payload: StartAutonomousValidationPayload) =>
      perform(() => startAutonomousValidation(projectId, payload)),

    reset: async () => {
      resetMockState();
      await refresh();
    },
  };
}

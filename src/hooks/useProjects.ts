import { useCallback, useEffect, useMemo, useState } from "react";
import type { BusinessProject, ProjectDraft } from "../domain/project";
import type { BusinessCategory } from "../domain/demand";
import type { ValidationLandingPage } from "../domain/experiment";
import type {
  AddEvidencePayload,
  LandingMetricsPayload,
  RecordExperimentPayload,
  ReplyPayload,
} from "../services/contracts";
import {
  addEvidence,
  approveCampaign,
  attachEvidenceToHypothesis,
  createBranch,
  createExperiment,
  createProject,
  launchMarketingExperiment,
  listProjects,
  recordCampaignReplies,
  recordExperimentResult,
  recordLandingPageMetrics,
  resetMockState,
  runMockResearch,
  updateIcp,
  updateLandingPage,
  updateValidationCategory,
} from "../services/mock/projectService";
import type { CreateExperimentPayload } from "../services/contracts";
import type { IcpProfile } from "../domain/demand";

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
    create: (draft: ProjectDraft) => perform(() => createProject(draft)),
    runResearch: (projectId: string) => perform(() => runMockResearch(projectId)),
    approveCampaign: (projectId: string, campaignId: string) => perform(() => approveCampaign(projectId, campaignId)),
    createBranch: (projectId: string) => perform(() => createBranch(projectId)),
    launchMarketingExperiment: (projectId: string) => perform(() => launchMarketingExperiment(projectId)),
    createExperiment: (projectId: string, payload: CreateExperimentPayload) =>
      perform(() => createExperiment(projectId, payload)),
    updateIcp: (projectId: string, updates: Partial<IcpProfile>) =>
      perform(() => updateIcp(projectId, updates)),
    addEvidence: (projectId: string, payload: AddEvidencePayload) => perform(() => addEvidence(projectId, payload)),
    attachEvidenceToHypothesis: (projectId: string, hypothesisId: string, evidenceId: string, relationship: "supports" | "contradicts") =>
      perform(() => attachEvidenceToHypothesis(projectId, hypothesisId, evidenceId, relationship)),
    recordExperimentResult: (projectId: string, experimentId: string, payload: RecordExperimentPayload) =>
      perform(() => recordExperimentResult(projectId, experimentId, payload)),
    recordCampaignReplies: (projectId: string, campaignId: string, replies: ReplyPayload[]) =>
      perform(() => recordCampaignReplies(projectId, campaignId, replies)),
    updateLandingPage: (projectId: string, pageId: string, updates: Partial<ValidationLandingPage>) =>
      perform(() => updateLandingPage(projectId, pageId, updates)),
    recordLandingPageMetrics: (projectId: string, pageId: string, metrics: LandingMetricsPayload) =>
      perform(() => recordLandingPageMetrics(projectId, pageId, metrics)),
    updateValidationCategory: (projectId: string, category: BusinessCategory) =>
      perform(() => updateValidationCategory(projectId, category)),
    reset: async () => {
      resetMockState();
      await refresh();
    },
  };
}


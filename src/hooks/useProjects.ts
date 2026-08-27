import { useCallback, useEffect, useMemo, useState } from "react";
import type { BusinessProject, ProjectDraft } from "../domain/project";
import {
  approveCampaign,
  createBranch,
  createProject,
  launchMarketingExperiment,
  listProjects,
  resetMockState,
  runMockResearch,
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
    create: (draft: ProjectDraft) => perform(() => createProject(draft)),
    runResearch: (projectId: string) => perform(() => runMockResearch(projectId)),
    approveCampaign: (projectId: string, campaignId: string) => perform(() => approveCampaign(projectId, campaignId)),
    createBranch: (projectId: string) => perform(() => createBranch(projectId)),
    launchMarketingExperiment: (projectId: string) => perform(() => launchMarketingExperiment(projectId)),
    reset: async () => {
      resetMockState();
      await refresh();
    },
  };
}

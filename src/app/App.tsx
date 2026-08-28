import { ClipboardCheck, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import type { ProjectDraft } from "../domain/project";
import { useProjects } from "../hooks/useProjects";
import { useSubscription } from "../hooks/useSubscription";
import { CommandPalette } from "../components/ui/CommandPalette";
import { parseRoute, type Route } from "./routes";
import { AppShell } from "./layout/AppShell";

import { WorkspaceHomeView } from "../features/workspace/WorkspaceHomeView";
import { ProjectsListView } from "../features/projects/ProjectsListView";
import { ProjectPage } from "../features/projects/ProjectPage";
import { SettingsView } from "../features/settings/SettingsView";

export function App() {
  const projectsApi = useProjects();
  const { subscription, setTier } = useSubscription();
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT" || target.isContentEditable)) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsCommandOpen((open) => !open);
        return;
      }

      if (route.name === "project" && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const keyNum = parseInt(event.key, 10);
        if (keyNum >= 1 && keyNum <= 7) {
          const tabs: Array<{ id: string }> = [
            { id: "overview" },
            { id: "research" },
            { id: "evidence" },
            { id: "validate" },
            { id: "branches" },
            { id: "diagnosis" },
            { id: "history" },
          ];
          const targetTab = tabs[keyNum - 1];
          if (targetTab) {
            event.preventDefault();
            navigate(`/projects/${route.projectId}/${targetTab.id}`);
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [route]);

  const activeProject = route.name === "project" ? projectsApi.byId.get(route.projectId) : undefined;
  const strongestProject = [...projectsApi.projects].sort((a, b) => b.confidence - a.confidence)[0];
  const attentionCount = projectsApi.projects.filter((project) =>
    project.experiments.some((experiment) => experiment.status === "needs_review" || experiment.status === "running"),
  ).length;

  function navigate(path: string) {
    window.history.pushState({}, "", path);
    setRoute(parseRoute(path));
  }

  function notify(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3200);
  }

  async function handleCreateProject(draft: ProjectDraft) {
    const project = await projectsApi.create(draft);
    navigate(`/projects/${project.id}`);
    notify("Mock project created. Evidence is synthetic until real services are connected.");
  }

  const routeKey = route.name === "project" ? `project-${route.projectId}-${route.tab}` : route.name;

  return (
    <AppShell
      route={route}
      projects={projectsApi.projects}
      activeProject={activeProject}
      subscription={subscription}
      onNavigate={navigate}
      onCommandOpen={() => setIsCommandOpen(true)}
      onNewProject={() => navigate("/projects")}
    >
      {projectsApi.isLoading && <LoadingState />}

      {!projectsApi.isLoading && (
        <div key={routeKey} className="view-transition-wrapper">
          {route.name === "home" && (
            <WorkspaceHomeView
              projects={projectsApi.projects}
              strongestProject={strongestProject}
              attentionCount={attentionCount}
              onNavigate={navigate}
              onRunResearch={projectsApi.runResearch}
              onCreateProject={handleCreateProject}
            />
          )}

          {route.name === "projects" && (
            <ProjectsListView
              projects={projectsApi.projects}
              onCreate={handleCreateProject}
              onOpen={(id) => navigate(`/projects/${id}`)}
              error={projectsApi.error}
            />
          )}

          {route.name === "project" && activeProject && (
            <ProjectPage
              project={activeProject}
              tab={route.tab}
              isWorking={projectsApi.isWorking}
              onNavigate={navigate}
              onRunResearch={projectsApi.runResearch}
              onApproveCampaign={projectsApi.approveCampaign}
              onCreateBranch={projectsApi.createBranch}
              onLaunchMarketingExperiment={projectsApi.launchMarketingExperiment}
              onCreateExperiment={projectsApi.createExperiment}
              onUpdateIcp={projectsApi.updateIcp}
              onAddEvidence={projectsApi.addEvidence}
              onAttachEvidenceToHypothesis={projectsApi.attachEvidenceToHypothesis}
              onRecordCampaignReplies={projectsApi.recordCampaignReplies}
              onUpdateLandingPage={projectsApi.updateLandingPage}
              onRecordLandingPageMetrics={projectsApi.recordLandingPageMetrics}
              onRecordExperimentResult={projectsApi.recordExperimentResult}
              onUpdateValidationCategory={projectsApi.updateValidationCategory}
              onNotice={notify}
            />
          )}

          {route.name === "project" && !activeProject && (
            <EmptyState
              title="Project not found"
              text="This mock workspace could not find that project id."
              action="Back to projects"
              onAction={() => navigate("/projects")}
            />
          )}

          {route.name === "settings" && (
            <SettingsView
              tier={subscription?.tier ?? "free"}
              onSetTier={setTier}
              onReset={async () => {
                await projectsApi.reset();
                notify("Mock workspace reset to seeded scenarios.");
                navigate("/");
              }}
            />
          )}
        </div>
      )}

      <CommandPalette
        isOpen={isCommandOpen}
        projects={projectsApi.projects}
        onClose={() => setIsCommandOpen(false)}
        onNavigate={navigate}
      />

      {notice && <div className="toast" role="status">{notice}</div>}
    </AppShell>
  );
}

function LoadingState() {
  return (
    <div className="loading-state">
      <Loader2 className="spin" size={24} />
      <strong>Loading mock workspace</strong>
    </div>
  );
}

function EmptyState({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return (
    <section className="empty-state">
      <ClipboardCheck size={24} />
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" onClick={onAction}>
        {action}
      </button>
    </section>
  );
}

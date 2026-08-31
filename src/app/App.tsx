import { ClipboardCheck, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ProjectDraft } from "../domain/project";
import { useProjects } from "../hooks/useProjects";
import { useSubscription } from "../hooks/useSubscription";
import { useAuth } from "../hooks/useAuth";
import { CommandPalette } from "../components/ui/CommandPalette";
import { parseRoute, type Route } from "./routes";
import { AppShell } from "./layout/AppShell";

import { WorkspaceHomeView } from "../features/workspace/WorkspaceHomeView";
import { ProjectsListView } from "../features/projects/ProjectsListView";
import { ProjectPage } from "../features/projects/ProjectPage";
import { SettingsView } from "../features/settings/SettingsView";
import { PublicValidationPage } from "../features/public/PublicValidationPage";
import { AuthView } from "../features/auth/AuthView";

export function App() {
  const projectsApi = useProjects();
  const { subscription, beginCheckout } = useSubscription();
  const auth = useAuth();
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
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function navigate(path: string) {
    window.history.pushState({}, "", path);
    setRoute(parseRoute(path));
  }

  function notify(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3200);
  }

  async function handleCreateProject(draft: ProjectDraft, destinationTabPath?: string) {
    const project = await projectsApi.create(draft);
    navigate(`/projects/${project.id}${destinationTabPath ?? ""}`);
    notify("Mock project created. Evidence is synthetic until real services are connected.");
  }

  // 1. Initial Auth Loading State
  if (auth.isLoading) {
    return <LoadingState message="Checking authentication session..." />;
  }

  // 2. Standalone Public Hosted Route (/v/:slug)
  if (route.name === "public_validation") {
    return (
      <PublicValidationPage
        slug={route.slug}
        projects={projectsApi.projects}
        onRecordPageView={projectsApi.recordPublicPageView}
        onRecordCtaSubmission={projectsApi.recordPublicCtaSubmission}
        onNavigate={navigate}
      />
    );
  }

  // 3. Unauthenticated Route Guard: Private routes redirect to login
  if (!auth.isAuthenticated) {
    const isAuthMode = route.name === "login" || route.name === "register" || route.name === "forgot_password";
    return (
      <AuthView
        mode={isAuthMode ? route.name : "login"}
        isWorking={auth.isLoading}
        onLogin={async (email, password) => {
          const s = await auth.login(email, password);
          navigate("/");
          return s;
        }}
        onRegister={async (name, email, password) => {
          const s = await auth.register(name, email, password);
          navigate("/");
          return s;
        }}
        onNavigate={navigate}
        onNotice={notify}
      />
    );
  }

  // 4. Authenticated user accessing auth routes redirects to workspace
  if (route.name === "login" || route.name === "register" || route.name === "forgot_password") {
    navigate("/");
    return null;
  }

  const activeProject = route.name === "project" ? projectsApi.byId.get(route.projectId) : undefined;
  const strongestProject = [...projectsApi.projects].sort((a, b) => b.confidence - a.confidence)[0];
  const attentionCount = projectsApi.projects.filter((project) =>
    project.experiments.some((experiment) => experiment.status === "needs_review" || experiment.status === "running")
  ).length;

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
              onUpdateProject={projectsApi.updateProject}
              onArchiveProject={projectsApi.archiveProject}
              onRestoreProject={projectsApi.restoreProject}
              onDeleteProject={projectsApi.deleteProject}
              onCreateHypothesis={projectsApi.createHypothesis}
              onUpdateHypothesis={projectsApi.updateHypothesis}
              onSetCurrentHypothesis={projectsApi.setCurrentHypothesis}
              onUpdateHypothesisStatus={projectsApi.updateHypothesisStatus}
              onRecordDecision={projectsApi.recordDecision}
              onRunResearch={projectsApi.runResearch}
              onAddEvidence={projectsApi.addEvidence}
              onAttachEvidenceToHypothesis={projectsApi.attachEvidenceToHypothesis}
              onCreateBranch={projectsApi.createBranch}
              onUpdateBranch={projectsApi.updateBranch}
              onUpdateBranchStatus={projectsApi.updateBranchStatus}
              onPromoteBranch={projectsApi.promoteBranch}
              onUpdateProspectState={projectsApi.updateProspectState}
              onBulkUpdateProspects={projectsApi.bulkUpdateProspects}
              onSaveOutreachMessage={projectsApi.saveOutreachMessage}
              onUpdateOutreachMessageState={projectsApi.updateOutreachMessageState}
              onApproveCampaign={projectsApi.approveCampaign}
              onRecordCampaignReplies={projectsApi.recordCampaignReplies}
              onCreateExperiment={projectsApi.createExperiment}
              onUpdateExperiment={projectsApi.updateExperiment}
              onUpdateExperimentStatus={projectsApi.updateExperimentStatus}
              onDuplicateExperiment={projectsApi.duplicateExperiment}
              onRecordExperimentResult={projectsApi.recordExperimentResult}
              onUpdateLandingPage={projectsApi.updateLandingPage}
              onPublishLandingPage={projectsApi.publishLandingPage}
              onRecordLandingPageMetrics={projectsApi.recordLandingPageMetrics}
              onUpdateIcp={projectsApi.updateIcp}
              onUpdateValidationCategory={projectsApi.updateValidationCategory}
              onRecordMetric={projectsApi.recordMetric}
              onDeleteMetric={projectsApi.deleteMetric}
              onLaunchMarketingExperiment={projectsApi.launchMarketingExperiment}
              onStartAutonomousValidation={projectsApi.startAutonomousValidation}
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
              user={auth.user}
              onBeginCheckout={beginCheckout}
              onLogout={async () => {
                await auth.logout();
                navigate("/login");
                notify("Signed out of session.");
              }}
              onReset={async () => {
                await projectsApi.reset();
                notify("Mock workspace reset to seeded scenarios.");
                navigate("/");
              }}
              onNotice={notify}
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

      {notice && typeof document !== "undefined" && createPortal(<div className="toast" role="status">{notice}</div>, document.body)}
    </AppShell>
  );
}

function LoadingState({ message = "Loading mock workspace" }: { message?: string }) {
  return (
    <div className="loading-state">
      <Loader2 className="spin" size={24} />
      <strong>{message}</strong>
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

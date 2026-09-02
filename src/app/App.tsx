import { Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { ProjectDraft } from "../domain/project";
import { useProjects } from "../hooks/useProjects";
import { useSubscription } from "../hooks/useSubscription";
import { useAuth } from "../hooks/useAuth";
import { CommandPalette } from "../components/ui/CommandPalette";
import { EmptyState } from "../components/ui/EmptyState";
import { parseRoute, type Route } from "./routes";
import { AppShell } from "./layout/AppShell";

import { WorkspaceHomeView } from "../features/workspace/WorkspaceHomeView";
import { ProjectsListView } from "../features/projects/ProjectsListView";
import { ProjectPage } from "../features/projects/ProjectPage";
import { SettingsView } from "../features/settings/SettingsView";
import { PublicValidationPage } from "../features/public/PublicValidationPage";
import { PublicLandingPage } from "../features/public/PublicLandingPage";
import { OnboardingView } from "../features/onboarding/OnboardingView";
import { AuthView } from "../features/auth/AuthView";
import { isDemoMode } from "../services/serviceFactory";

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
    notify(isDemoMode ? "Demo project created. Evidence is synthetic." : "Project created.");
  }

  const [pendingDraft, setPendingDraft] = useState<ProjectDraft | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const stored = sessionStorage.getItem("analyzr_pending_draft");
      return stored ? (JSON.parse(stored) as ProjectDraft) : null;
    } catch {
      return null;
    }
  });

  function handlePendingDraftSubmit(draft: ProjectDraft) {
    setPendingDraft(draft);
    if (typeof window !== "undefined") {
      try {
        sessionStorage.setItem("analyzr_pending_draft", JSON.stringify(draft));
      } catch {
        // ignore
      }
    }
  }

  // 1. Initial Auth Loading State
  if (auth.isLoading) {
    return <LoadingState message="Checking authentication session..." />;
  }

  // 2. Standalone Public Hosted Route (/v/:slug)
  if (route.name === "public_validation") {
    return <PublicValidationPage slug={route.slug} onNavigate={navigate} />;
  }

  // Helper to extract returnTo query param
  const returnToParam =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("returnTo") || undefined
      : undefined;

  // 3. Explicit Auth Mode (Login / Register / Forgot Password)
  if (route.name === "login" || route.name === "register" || route.name === "forgot_password") {
    return (
      <AuthView
        mode={route.name}
        isWorking={auth.isLoading}
        returnTo={returnToParam}
        onLogin={async (email, password) => {
          const s = await auth.login(email, password);
          if (pendingDraft) {
            const draft = pendingDraft;
            setPendingDraft(null);
            if (typeof window !== "undefined") sessionStorage.removeItem("analyzr_pending_draft");
            await handleCreateProject(draft);
          } else {
            navigate(returnToParam || "/projects");
          }
          return s;
        }}
        onRegister={async (name, email, password) => {
          const s = await auth.register(name, email, password);
          if (pendingDraft) {
            const draft = pendingDraft;
            setPendingDraft(null);
            if (typeof window !== "undefined") sessionStorage.removeItem("analyzr_pending_draft");
            await handleCreateProject(draft);
          } else {
            navigate(returnToParam || "/onboarding");
          }
          return s;
        }}
        onNavigate={navigate}
        onNotice={notify}
      />
    );
  }

  // 4. Public Landing / Pricing Routes (/landing, /pricing)
  if (route.name === "landing" || route.name === "pricing") {
    return (
      <PublicLandingPage
        isAuthenticated={auth.isAuthenticated}
        onNavigate={navigate}
        pendingDraft={pendingDraft}
        onPendingDraftSubmit={handlePendingDraftSubmit}
      />
    );
  }


  // 6. First-time Onboarding View (frictionless project creation, no login required)
  if (route.name === "onboarding") {
    return (
      <OnboardingView
        isWorking={projectsApi.isWorking}
        onCreateProject={handleCreateProject}
        onNavigate={navigate}
      />
    );
  }

  // 7. Workspace Routes (home, projects, project detail, settings)
  // Accessible to ALL users freely - no forced authentication guard!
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
      onNewProject={() => navigate("/onboarding")}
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
              description="This workspace could not find that project ID. It may have been deleted, archived, or does not exist."
              actionLabel="Back to scenarios"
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
                notify(isDemoMode ? "Demo workspace reset to seeded scenarios." : "Workspace refreshed.");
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
        activeProject={activeProject}
        onClose={() => setIsCommandOpen(false)}
        onNavigate={navigate}
      />

      {notice && typeof document !== "undefined" && createPortal(<div className="toast" role="status">{notice}</div>, document.body)}
    </AppShell>
  );
}

function LoadingState({ message = "Loading workspace" }: { message?: string }) {
  return (
    <div className="loading-state">
      <Loader2 className="spin" size={24} />
      <strong>{message}</strong>
    </div>
  );
}

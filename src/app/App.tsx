import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { createPortal } from "react-dom";
import type { BusinessProject, ProjectDraft } from "../domain/project";
import { useProjectAccess } from "../hooks/useProjectAccess";
import { useProjects } from "../hooks/useProjects";
import { useSubscription } from "../hooks/useSubscription";
import { useAuth } from "../hooks/useAuth";
import { AiProgressDialog } from "../components/ui/AiProgressDialog";
import { CommandPalette } from "../components/ui/CommandPalette";
import { EmptyState } from "../components/ui/EmptyState";
import { ErrorBoundary } from "../components/ui/ErrorBoundary";
import { parseRoute, type Route } from "./routes";
import { AppShell } from "./layout/AppShell";

// Eagerly loaded — needed on first paint for all users
import { WorkspaceHomeView } from "../features/workspace/WorkspaceHomeView";
import {
  INITIAL_ANALYSIS_STAGES,
  runInitialAnalysisPipeline,
} from "../features/workspace/initialAnalysisPipeline";
import { ProjectsListView } from "../features/projects/ProjectsListView";
import { KeyboardShortcutsModal } from "../components/ui/KeyboardShortcutsModal";
import { buildEightDimensionCertaintyBaseline } from "../domain/certainty";
import { activeAuthService, isDemoMode, usesMockServices } from "../services/serviceFactory";
import { resetMockState } from "../services/mock/projectService";
import { startValidationBoard } from "../services/mock/validationBoardService";
import { ensureInitialSwotEntries } from "../services/swotService";
import { captureTeamInviteToken, clearTeamInviteToken, readTeamInviteToken } from "../features/settings/teamInviteToken";
import { pivotDraftPayload } from "../services/pivotBranch";

// Lazily loaded — deferred until the route is first visited
const PublicValidationPage = lazy(() => import("../features/public/PublicValidationPage").then(m => ({ default: m.PublicValidationPage })));
const PublicLandingPage = lazy(() => import("../features/public/PublicLandingPage").then(m => ({ default: m.PublicLandingPage })));
const ProjectPage = lazy(() => import("../features/projects/ProjectPage").then(m => ({ default: m.ProjectPage })));
const SettingsView = lazy(() => import("../features/settings/SettingsView").then(m => ({ default: m.SettingsView })));
const TeamInviteView = lazy(() => import("../features/settings/TeamInviteView").then(m => ({ default: m.TeamInviteView })));
const AuthView = lazy(() => import("../features/auth/AuthView").then(m => ({ default: m.AuthView })));
const McpDeviceAuthView = lazy(() => import("../features/auth/McpDeviceAuthView").then(m => ({ default: m.McpDeviceAuthView })));
const ValidationDossierView = lazy(() => import("../features/dossier/ValidationDossierView").then(m => ({ default: m.ValidationDossierView })));
const SharedReportPage = lazy(() => import("../features/dossier/SharedReportPage").then(m => ({ default: m.SharedReportPage })));


export function App() {
  const [route, setRoute] = useState<Route>(() => {
    captureTeamInviteToken();
    return parseRoute(window.location.pathname, window.location.hostname, window.location.search);
  });
  const publicDocument = route.name === "shared_report" || route.name === "public_validation" || route.name === "public_custom_domain";
  const projectsApi = useProjects(!publicDocument);
  const { subscription, beginCheckout, openCustomerPortal, refresh, clear: clearSubscription } = useSubscription(!publicDocument);
  const auth = useAuth();
  const projectAccess = useProjectAccess(route.name === "project" ? route.projectId : undefined, auth.user?.id, usesMockServices);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isAppPipelineOpen, setIsAppPipelineOpen] = useState(false);
  const [pipelineStageIndex, setPipelineStageIndex] = useState(0);
  const [pipelineDetail, setPipelineDetail] = useState(INITIAL_ANALYSIS_STAGES[0].label);
  const [notice, setNotice] = useState<string | null>(null);
  const pivotCreationInFlight = useRef(false);

  useEffect(() => {
    const onPopState = () => {
      captureTeamInviteToken();
      setRoute(parseRoute(window.location.pathname, window.location.hostname, window.location.search));
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const requiresAuth =
    route.name === "mcp_auth" ||
    (!usesMockServices &&
      (route.name === "projects" ||
        route.name === "boards" ||
        route.name === "project" || route.name === "report" || route.name === "settings" || route.name === "team_invite"));

  useEffect(() => {
    if (!auth.isLoading && !auth.error && !auth.isAuthenticated && requiresAuth) {
      const destination = `${window.location.pathname}${window.location.search}`;
      const loginPath = `/login?returnTo=${encodeURIComponent(destination)}`;
      window.history.replaceState({}, "", loginPath);
      setRoute(parseRoute(loginPath, window.location.hostname, window.location.search));
    }
  }, [auth.isLoading, auth.error, auth.isAuthenticated, requiresAuth]);

  useEffect(() => {
    if (route.name === "boards" && !auth.isLoading && (auth.isAuthenticated || usesMockServices)) {
      if (!projectsApi.isLoading) {
        if (projectsApi.projects.length > 0) {
          const targetProject = projectsApi.projects[0];
          const targetPath = `/projects/${targetProject.id}/board`;
          window.history.replaceState({}, "", targetPath);
          setRoute(parseRoute(targetPath, window.location.hostname, window.location.search));
        } else {
          window.history.replaceState({}, "", "/projects");
          setRoute(parseRoute("/projects", window.location.hostname, window.location.search));
        }
      }
    }
  }, [route.name, auth.isLoading, auth.isAuthenticated, projectsApi.isLoading, projectsApi.projects]);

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
        return;
      }

      if (event.key === "?" || ((event.ctrlKey || event.metaKey) && event.key === "/")) {
        event.preventDefault();
        setIsShortcutsOpen((open) => !open);
        return;
      }

      // Quick capture evidence hotkey (E)
      if ((event.key === "e" || event.key === "E") && !event.ctrlKey && !event.metaKey && !event.altKey) {
        if (route.name === "project") {
          event.preventDefault();
          navigate(`/projects/${route.projectId}/evidence?quick=true`);
          return;
        }
      }

      // Unified stage navigation (Ctrl/Meta+1..4 or bare 1..9 tab jumps) when inside a project
      if (!event.altKey && event.key >= "1" && event.key <= "9") {
        const hasModifier = event.ctrlKey || event.metaKey;
        const hasOpenDialog = typeof document !== "undefined" && Boolean(document.querySelector('[role="dialog"]'));
        if (route.name === "project" && !hasOpenDialog) {
          event.preventDefault();
          const keyNum = parseInt(event.key, 10);
          if (hasModifier) {
            if (keyNum === 1) {
              navigate(`/projects/${route.projectId}`);
            } else if (keyNum === 2) {
              navigate(`/projects/${route.projectId}/evidence`);
            } else if (keyNum === 3) {
              navigate(`/projects/${route.projectId}/validate`);
            } else if (keyNum === 4) {
              navigate(`/projects/${route.projectId}/dossier`);
            } else {
              const legacyMap: Record<number, string> = {
                5: "branches",
                6: "diagnosis",
                7: "history",
                8: "board",
                9: "dossier",
              };
              const targetTab = legacyMap[keyNum];
              if (targetTab) {
                navigate(`/projects/${route.projectId}/${targetTab}`);
              }
            }
          } else {
            const tabMap: Record<number, string> = {
              1: "",
              2: "/research",
              3: "/evidence",
              4: "/validate",
              5: "/branches",
              6: "/diagnosis",
              7: "/history",
              8: "/board",
              9: "/dossier",
            };
            if (keyNum in tabMap) {
              navigate(`/projects/${route.projectId}${tabMap[keyNum]}`);
            }
          }
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [route]);

  function navigate(path: string) {
    window.history.pushState({}, "", path);
    captureTeamInviteToken();
    setRoute(parseRoute(path, window.location.hostname, window.location.search));
  }

  function notify(message: string) {
    setNotice(message);
    window.setTimeout(() => setNotice(null), 3200);
  }

  async function createPivotDraft(project: BusinessProject) {
    if (pivotCreationInFlight.current) return;
    pivotCreationInFlight.current = true;
    try {
      await projectsApi.createBranch(project.id, pivotDraftPayload(project));
      navigate(`/projects/${project.id}/branches`);
      notify("Draft branch created. Define the alternative buyer or offer before testing.");
    } catch {
      notify("Could not create the draft branch. Please try again.");
    } finally {
      pivotCreationInFlight.current = false;
    }
  }

  async function createAndAnalyzeProject(draft: ProjectDraft, destinationTabPath?: string): Promise<BusinessProject> {
    const project = await projectsApi.create(draft);
    await runInitialAnalysisPipeline(project, {
      runResearch: (projectId) => projectsApi.runResearch(projectId, { isInitialPipeline: true }),
      startValidationBoard: (projectId) => startValidationBoard(projectId),
      startAutonomousValidation: usesMockServices
        ? (projectId) =>
            projectsApi.startAutonomousValidation(projectId, {
              goal: "validate_current_idea",
              maxIterations: 3,
            })
        : undefined,
      synthesizeDiagnosis: async (targetProject) => {
        buildEightDimensionCertaintyBaseline(targetProject);
        await ensureInitialSwotEntries(targetProject);
      },
      onStageChange: (stageIdx, detail) => {
        setPipelineStageIndex(stageIdx);
        setPipelineDetail(detail);
      },
    });
    clearPendingDraft();
    navigate(`/projects/${project.id}${destinationTabPath ?? ""}`);
    notify(isDemoMode ? "Demo project created. Evidence is synthetic." : "Project created.");
    return project;
  }

  async function handleCreateProject(draft: ProjectDraft, destinationTabPath?: string) {
    const showAppDialog = route.name !== "home";
    if (showAppDialog) {
      setPipelineStageIndex(0);
      setPipelineDetail(INITIAL_ANALYSIS_STAGES[0].label);
      setIsAppPipelineOpen(true);
    }
    try {
      await createAndAnalyzeProject(draft, destinationTabPath);
    } finally {
      if (showAppDialog) {
        setIsAppPipelineOpen(false);
      }
    }
  }

  const [pendingDraft, setPendingDraft] = useState<ProjectDraft | null>(() => {
    if (typeof window === "undefined") return null;
    try {
      const stored = localStorage.getItem("anlyzr_pending_draft") || sessionStorage.getItem("anlyzr_pending_draft");
      return stored ? (JSON.parse(stored) as ProjectDraft) : null;
    } catch {
      return null;
    }
  });

  function clearPendingDraft() {
    setPendingDraft(null);
    try {
      localStorage.removeItem("anlyzr_pending_draft");
      sessionStorage.removeItem("anlyzr_pending_draft");
    } catch {
      // Storage can be unavailable in private browsing modes.
    }
  }

  function handlePendingDraftSubmit(draft: ProjectDraft) {
    if (auth.isAuthenticated) return;
    setPendingDraft(draft);
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem("anlyzr_pending_draft", JSON.stringify(draft));
        sessionStorage.setItem("anlyzr_pending_draft", JSON.stringify(draft));
      } catch {
        // ignore
      }
    }
  }

  // 1. Standalone Public Hosted Routes (bypasses auth completely)
  if (route.name === "shared_report") {
    return <Suspense fallback={<LoadingState />}><SharedReportPage /></Suspense>;
  }
  if (route.name === "public_validation") {
    return <Suspense fallback={<LoadingState />}><PublicValidationPage slug={route.slug} onNavigate={navigate} /></Suspense>;
  }
  if (route.name === "public_custom_domain") {
    return <Suspense fallback={<LoadingState />}><PublicValidationPage domain={route.domain} onNavigate={navigate} /></Suspense>;
  }

  // 2. Initial Auth Loading State
  if (auth.isLoading) {
    return <LoadingState message="Checking authentication session..." />;
  }

  if (auth.error && requiresAuth) {
    return <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 24 }}>
      <div className="panel" role="alert" style={{ maxWidth: 520, padding: 24 }}>
        <h1>Could not confirm your session</h1>
        <p>{auth.error}</p>
        <button type="button" className="primary-action" onClick={() => void auth.retry()}>Retry connection</button>
      </div>
    </main>;
  }

  // Helper to extract returnTo / redirect query param
  const returnToParam =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search).get("returnTo") ||
        new URLSearchParams(window.location.search).get("redirect") ||
        undefined
      : undefined;

  const handlePostAuthRedirect = async (defaultPath: string) => {
    projectsApi.clear();
    clearSubscription();
    await Promise.all([projectsApi.refresh(), refresh()]);
    let draftToUse = pendingDraft;
    let intendedPlan: string | null = null;
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      intendedPlan = params.get("plan") || sessionStorage.getItem("anlyzr_intended_plan");
      if (intendedPlan) {
        sessionStorage.removeItem("anlyzr_intended_plan");
      }
    }
    if (!draftToUse && typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem("anlyzr_pending_draft") || sessionStorage.getItem("anlyzr_pending_draft");
        if (raw) draftToUse = JSON.parse(raw) as ProjectDraft;
      } catch {
        // ignore
      }
    }
    if (returnToParam === "/team/invite" || returnToParam?.startsWith("/mcp-auth")) {
      navigate(returnToParam);
    } else if (draftToUse) {
      await handleCreateProject(draftToUse);
      if (intendedPlan && intendedPlan !== "free") {
        navigate(`/settings?upgrade=${intendedPlan}`);
      }
    } else if (returnToParam) {
      navigate(returnToParam);
    } else if (intendedPlan && intendedPlan !== "free") {
      navigate(`/settings?upgrade=${intendedPlan}`);
    } else {
      navigate(defaultPath);
    }
  };

  // 3. Explicit Auth Mode (Login / Register / Forgot Password)
  if (route.name === "login" || route.name === "register" || route.name === "forgot_password") {
    return (
      <Suspense fallback={<LoadingState />}>
        <AuthView
        mode={route.name}
        isWorking={auth.isLoading}
        returnTo={returnToParam}
        onLogin={async (email, password) => {
          const s = await auth.login(email, password);
          await handlePostAuthRedirect("/");
          return s;
        }}
        onRegister={async (name, email, password) => {
          const s = await auth.register(name, email, password);
          await handlePostAuthRedirect("/projects");
          return s;
        }}
        onForgotPassword={(email) => activeAuthService.forgotPassword(email)}
        onResetPassword={(token, password) => activeAuthService.resetPassword(token, password)}
        onNavigate={navigate}
        onNotice={notify}
      />
      </Suspense>
    );
  }

  // 4. Public Landing / Pricing Routes (/landing, /pricing, or unauthenticated root / in production)
  const isUnauthenticatedGuestOnRoot = route.name === "home" && !auth.isAuthenticated && !usesMockServices;
  if (route.name === "landing" || route.name === "pricing" || isUnauthenticatedGuestOnRoot) {
    return (
      <Suspense fallback={<LoadingState />}>
        <PublicLandingPage
          isAuthenticated={auth.isAuthenticated}
          onNavigate={navigate}
          pendingDraft={pendingDraft}
          onPendingDraftSubmit={handlePendingDraftSubmit}
          onCreateProject={handleCreateProject}
          onBeginCheckout={beginCheckout}
        />
      </Suspense>
    );
  }

  // 5. Standalone Validation Dossier / Investor Memo (/report/:id)
  if (requiresAuth && !auth.isAuthenticated) {
    return <LoadingState message="Redirecting to sign in..." />;
  }

  if (route.name === "mcp_auth") {
    return (
      <Suspense fallback={<LoadingState />}>
        <McpDeviceAuthView
          initialCode={route.code}
          userEmail={auth.user?.email}
          authService={activeAuthService}
          onNavigate={navigate}
          onNotice={notify}
        />
      </Suspense>
    );
  }

  if (route.name === "team_invite") {
    return <Suspense fallback={<LoadingState />}>
      <TeamInviteView
        token={readTeamInviteToken()}
        onAccepted={async () => {
          clearTeamInviteToken();
          projectsApi.clear();
          clearSubscription();
          await Promise.all([projectsApi.refresh(), refresh()]);
          navigate("/settings");
          notify("Invitation accepted. Shared projects will appear in your Projects list.");
        }}
        onSwitchAccount={async () => {
          await auth.logout();
          projectsApi.clear();
          clearSubscription();
          navigate(`/login?returnTo=${encodeURIComponent("/team/invite")}`);
        }}
        onDecline={() => {
          clearTeamInviteToken();
          navigate("/");
          notify("Invitation declined.");
        }}
      />
    </Suspense>;
  }

  if (route.name === "report") {
    const reportProject = projectsApi.byId.get(route.projectId) || projectsApi.projects.find((p) => p.id === route.projectId);
    if (!reportProject) {
      return (
        <div style={{ padding: "60px 20px", maxWidth: "600px", margin: "0 auto", textAlign: "center" }}>
          <h2>Validation Memo Not Found</h2>
          <p style={{ color: "var(--muted, #86868b)", marginBottom: "20px" }}>
            The validation dossier with ID <code>{route.projectId}</code> could not be found or has not been created yet.
          </p>
          <button type="button" className="btn-primary" onClick={() => navigate("/")}>
            Go to Workspace
          </button>
        </div>
      );
    }
    return (
      <Suspense fallback={<LoadingState />}>
        <div style={{ background: "var(--bg, #f5f5f7)", minHeight: "100vh", padding: "30px 20px" }}>
          <ValidationDossierView
            project={reportProject}
            canShare={usesMockServices || reportProject.workspaceOwnerId === auth.user?.id}
            onNavigate={navigate}
            onCreatePivotBranch={() => createPivotDraft(reportProject)}
            isWorking={projectsApi.isWorking}
            onNotice={notify}
            isStandalone
          />
        </div>
      </Suspense>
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
      user={auth.user}
      onNavigate={navigate}
      onCommandOpen={() => setIsCommandOpen(true)}
      onNewProject={() => navigate("/projects")}
      onShortcutsOpen={() => setIsShortcutsOpen(true)}
    >
      {projectsApi.error && !projectsApi.isLoading && (
        <div role="alert" className="panel" style={{ padding: "16px 20px", marginBottom: 16 }}>
          <strong>Workspace request failed</strong>
          <p style={{ margin: "6px 0 12px" }}>{projectsApi.error}</p>
          <button type="button" className="primary-action" onClick={() => void projectsApi.refresh()}>
            Retry loading projects
          </button>
        </div>
      )}
      {projectsApi.isLoading && projectsApi.projects.length === 0 && <LoadingState />}

      {(!projectsApi.isLoading || projectsApi.projects.length > 0) && (
        <ErrorBoundary>
          <Suspense fallback={<LoadingState />}>
        <div key={routeKey} className="view-transition-wrapper">
          {route.name === "home" && (
            <WorkspaceHomeView
              projects={projectsApi.projects}
              strongestProject={strongestProject}
              attentionCount={attentionCount}
              onNavigate={navigate}
              onRunResearch={projectsApi.runResearch}
              onCreateProject={createAndAnalyzeProject}
            />
          )}

          {route.name === "boards" && (
            <LoadingState message="Redirecting to validation board..." />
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
              permissions={projectAccess.permissions}
              accessError={projectAccess.error}
              isOwner={projectAccess.owner}
              canShareReport={usesMockServices || activeProject.workspaceOwnerId === auth.user?.id}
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
              onCreatePivotBranch={() => createPivotDraft(activeProject)}
              onUpdateBranch={projectsApi.updateBranch}
              onUpdateBranchStatus={projectsApi.updateBranchStatus}
              onSelectBranch={projectsApi.selectBranch}
              onPromoteBranch={projectsApi.promoteBranch}
              onCreateProspect={projectsApi.createProspect}
              onCreateCampaign={projectsApi.createCampaign}
              onDraftOutreachMessage={projectsApi.draftOutreachMessage}
              onDiscoverProspects={projectsApi.discoverProspects}
              onUpdateProspectState={projectsApi.updateProspectState}
              onBulkUpdateProspects={projectsApi.bulkUpdateProspects}
              onSaveOutreachMessage={projectsApi.saveOutreachMessage}
              onUpdateOutreachMessageState={projectsApi.updateOutreachMessageState}
              onApproveCampaign={projectsApi.approveCampaign}
              onRecordCampaignReplies={projectsApi.recordCampaignReplies}
              onSynthesizeReplies={projectsApi.synthesizeReplies}
              onDispatchCampaign={projectsApi.dispatchCampaign}
              onReconcileCampaignDelivery={projectsApi.reconcileCampaignDelivery}
              onRetryCampaignDelivery={projectsApi.retryCampaignDelivery}
              onGetCampaignDeliveryStatus={projectsApi.getCampaignDeliveryStatus}
              onCreateExperiment={projectsApi.createExperiment}
              onUpdateExperiment={projectsApi.updateExperiment}
              onUpdateExperimentStatus={projectsApi.updateExperimentStatus}
              onDuplicateExperiment={projectsApi.duplicateExperiment}
              onRecordExperimentResult={projectsApi.recordExperimentResult}
              onUpdateLandingPage={projectsApi.updateLandingPage}
              onPublishLandingPage={projectsApi.publishLandingPage}
              onUnpublishLandingPage={projectsApi.unpublishLandingPage}
              onRecordLandingPageMetrics={projectsApi.recordLandingPageMetrics}
              onUpdateIcp={projectsApi.updateIcp}
              onUpdateValidationCategory={projectsApi.updateValidationCategory}
              onRecordMetric={projectsApi.recordMetric}
              onDeleteMetric={projectsApi.deleteMetric}
              onLaunchMarketingExperiment={projectsApi.launchMarketingExperiment}
              onStartAutonomousValidation={projectsApi.startAutonomousValidation}
              onRefreshProject={projectsApi.refresh}
              onNotice={notify}
            />
          )}

          {route.name === "project" && !activeProject && (
            <EmptyState
              title="Project not found"
              description="This workspace could not find that project ID. It may have been deleted, archived, or does not exist."
              actionLabel="Back to projects"
              onAction={() => navigate("/projects")}
            />
          )}

          {route.name === "settings" && (
            <SettingsView
              tier={subscription?.tier ?? "free"}
              user={auth.user}
              onBeginCheckout={beginCheckout}
              onOpenCustomerPortal={openCustomerPortal}
              onRefreshSubscription={refresh}
              onWorkspaceChanged={projectsApi.refresh}
              initialUpgradeTier={
                typeof window !== "undefined"
                  ? (new URLSearchParams(window.location.search).get("upgrade") as import("../domain/subscription").SubscriptionTier | undefined)
                  : undefined
              }
              onLogout={async () => {
                await auth.logout();
                projectsApi.clear();
                clearSubscription();
                navigate("/login");
                notify("Signed out of session.");
              }}
              onReset={isDemoMode ? async () => {
                resetMockState();
                await Promise.all([projectsApi.refresh(), refresh()]);
                navigate("/");
              } : undefined}
              onNotice={notify}
            />
          )}
        </div>
          </Suspense>
        </ErrorBoundary>
      )}

      <CommandPalette
        isOpen={isCommandOpen}
        projects={projectsApi.projects}
        activeProject={activeProject}
        onClose={() => setIsCommandOpen(false)}
        onNavigate={navigate}
      />

      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      <AiProgressDialog
        isOpen={isAppPipelineOpen}
        title="Running Automated Analysis Pipeline"
        subtitle="Researching market signals, running validation board, and synthesizing baseline thesis..."
        stages={INITIAL_ANALYSIS_STAGES}
        currentStageIndex={pipelineStageIndex}
        detailMessage={pipelineDetail}
        isComplete={false}
      />

      {notice &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="toast"
            role="status"
            style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "10px" }}
          >
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label="Dismiss notification"
              style={{
                background: "none",
                border: "none",
                color: "inherit",
                cursor: "pointer",
                padding: "2px",
                opacity: 0.8,
                display: "inline-flex",
                alignItems: "center",
              }}
            >
              <X size={14} />
            </button>
          </div>,
          document.body
        )}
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

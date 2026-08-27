import {
  AlertCircle,
  ArrowRight,
  Beaker,
  BookOpen,
  Boxes,
  ChevronRight,
  ClipboardCheck,
  GitBranch,
  Home,
  Loader2,
  MailCheck,
  Menu,
  Plus,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { BusinessProject, DecisionState, ProjectDraft, ProjectStage } from "../domain/project";
import type { SubscriptionTier } from "../domain/subscription";
import { useProjects } from "../hooks/useProjects";
import { useSubscription } from "../hooks/useSubscription";

type Route =
  | { name: "home" }
  | { name: "projects" }
  | { name: "project"; projectId: string; tab: ProjectTab }
  | { name: "settings" };

type ProjectTab = "overview" | "research" | "evidence" | "validate" | "branches" | "diagnosis" | "history";

const tabs: Array<{ id: ProjectTab; label: string }> = [
  { id: "overview", label: "Overview" },
  { id: "research", label: "Research" },
  { id: "evidence", label: "Evidence" },
  { id: "validate", label: "Validate" },
  { id: "branches", label: "Branches" },
  { id: "diagnosis", label: "Diagnosis" },
  { id: "history", label: "History" },
];

export function App() {
  const projectsApi = useProjects();
  const { subscription, setTier } = useSubscription();
  const [route, setRoute] = useState<Route>(() => parseRoute(window.location.pathname));
  const [isNavOpen, setIsNavOpen] = useState(false);
  const [isCommandOpen, setIsCommandOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const onPopState = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const activeProject = route.name === "project" ? projectsApi.byId.get(route.projectId) : undefined;
  const strongestProject = [...projectsApi.projects].sort((a, b) => b.confidence - a.confidence)[0];
  const attentionCount = projectsApi.projects.filter((project) =>
    project.experiments.some((experiment) => experiment.status === "needs_review" || experiment.status === "running"),
  ).length;

  function navigate(path: string) {
    window.history.pushState({}, "", path);
    setRoute(parseRoute(path));
    setIsNavOpen(false);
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

  return (
    <div className="app-shell">
      <aside className={`sidebar ${isNavOpen ? "is-open" : ""}`} aria-label="Workspace navigation">
        <div className="brand-row">
          <div className="brand-mark">A</div>
          <div>
            <strong>Analyzr</strong>
            <span>Validation OS</span>
          </div>
        </div>

        <button className="primary-create" type="button" onClick={() => navigate("/projects")}>
          <Plus size={16} /> New business idea
        </button>

        <nav className="nav-list">
          <NavButton active={route.name === "home"} icon={<Home size={17} />} onClick={() => navigate("/")}>
            Home
          </NavButton>
          <NavButton active={route.name === "projects"} icon={<Boxes size={17} />} onClick={() => navigate("/projects")}>
            Projects
          </NavButton>
          <NavButton active={route.name === "settings"} icon={<Settings size={17} />} onClick={() => navigate("/settings")}>
            Settings
          </NavButton>
        </nav>

        <section className="sidebar-section">
          <header>
            <span>Active Projects</span>
            <small>{projectsApi.projects.length}</small>
          </header>
          <div className="project-list">
            {projectsApi.projects.map((project) => (
              <button
                type="button"
                key={project.id}
                className={activeProject?.id === project.id ? "project-link is-active" : "project-link"}
                onClick={() => navigate(`/projects/${project.id}`)}
              >
                <span>{project.name}</span>
                <small>{decisionLabel(project.decision)}</small>
              </button>
            ))}
          </div>
        </section>

        <section className="sidebar-card">
          <div className="tier-line">
            <span>{subscription?.tier ?? "free"} tier</span>
            <strong>{subscription ? `${subscription.creditsRemaining}/${subscription.creditsTotal}` : "--"}</strong>
          </div>
          <div className="meter">
            <i style={{ width: `${subscription ? (subscription.creditsRemaining / subscription.creditsTotal) * 100 : 0}%` }} />
          </div>
          <p>Upgrade surfaces are simulated. No billing happens in this frontend.</p>
        </section>
      </aside>

      <div className="mobile-bar">
        <button type="button" aria-label="Open navigation" onClick={() => setIsNavOpen(true)}>
          <Menu size={18} />
        </button>
        <strong>Analyzr</strong>
        <button type="button" aria-label="Open command palette" onClick={() => setIsCommandOpen(true)}>
          <Search size={18} />
        </button>
      </div>

      <main className="workspace">
        <TopStrip
          route={route}
          project={activeProject}
          onCommand={() => setIsCommandOpen(true)}
          onCreate={() => navigate("/projects")}
        />

        <div className="mock-banner" role="note">
          <ShieldAlert size={16} />
          Frontend foundation only. Research, sources, prospects, replies, billing, and analytics are synthetic fixtures or in-browser state.
        </div>

        {projectsApi.isLoading && <LoadingState />}
        {!projectsApi.isLoading && route.name === "home" && (
          <WorkspaceHome
            projects={projectsApi.projects}
            strongestProject={strongestProject}
            attentionCount={attentionCount}
            onNavigate={navigate}
            onRunResearch={projectsApi.runResearch}
          />
        )}
        {!projectsApi.isLoading && route.name === "projects" && (
          <ProjectsPage projects={projectsApi.projects} onCreate={handleCreateProject} onOpen={(id) => navigate(`/projects/${id}`)} error={projectsApi.error} />
        )}
        {!projectsApi.isLoading && route.name === "project" && activeProject && (
          <ProjectPage
            project={activeProject}
            tab={route.tab}
            isWorking={projectsApi.isWorking}
            onNavigate={navigate}
            onRunResearch={projectsApi.runResearch}
            onApproveCampaign={projectsApi.approveCampaign}
            onCreateBranch={projectsApi.createBranch}
            onLaunchMarketingExperiment={projectsApi.launchMarketingExperiment}
            onNotice={notify}
          />
        )}
        {!projectsApi.isLoading && route.name === "project" && !activeProject && (
          <EmptyState title="Project not found" text="This mock workspace could not find that project id." action="Back to projects" onAction={() => navigate("/projects")} />
        )}
        {!projectsApi.isLoading && route.name === "settings" && (
          <SettingsPage
            tier={subscription?.tier ?? "free"}
            onSetTier={setTier}
            onReset={async () => {
              await projectsApi.reset();
              notify("Mock workspace reset to seeded scenarios.");
              navigate("/");
            }}
          />
        )}
      </main>

      {isNavOpen && <button type="button" className="nav-scrim" aria-label="Close navigation" onClick={() => setIsNavOpen(false)} />}
      <CommandPalette
        isOpen={isCommandOpen}
        projects={projectsApi.projects}
        onClose={() => setIsCommandOpen(false)}
        onNavigate={navigate}
      />
      {notice && <div className="toast" role="status">{notice}</div>}
    </div>
  );
}

function TopStrip({ route, project, onCommand, onCreate }: { route: Route; project?: BusinessProject; onCommand: () => void; onCreate: () => void }) {
  const title = route.name === "home" ? "Home" : route.name === "projects" ? "Projects" : route.name === "settings" ? "Settings" : project?.name ?? "Project";
  return (
    <header className="top-strip">
      <div>
        <span>Hypothesis {"->"} Evidence {"->"} Experiment {"->"} Decision</span>
        <strong>{title}</strong>
      </div>
      <div className="top-actions">
        <button type="button" className="search-trigger" onClick={onCommand}>
          <Search size={15} />
          <span>Search projects or routes</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button type="button" onClick={onCreate}>
          <Plus size={15} /> New
        </button>
      </div>
    </header>
  );
}

function WorkspaceHome({
  projects,
  strongestProject,
  attentionCount,
  onNavigate,
  onRunResearch,
}: {
  projects: BusinessProject[];
  strongestProject?: BusinessProject;
  attentionCount: number;
  onNavigate: (path: string) => void;
  onRunResearch: (projectId: string) => Promise<BusinessProject>;
}) {
  return (
    <div className="workspace-stack">
      <section className="home-hero">
        <div>
          <h1>Find the assumptions most likely to kill this idea.</h1>
          <p>Analyzr keeps each business project tied to hypotheses, evidence, experiments, results, and decisions so learning survives every pivot.</p>
        </div>
        <div className="decision-board" aria-label="Decision summary">
          {["Hypothesis", "Evidence", "Experiment", "Result", "Decision"].map((step, index) => (
            <div key={step}>
              <span>{index + 1}</span>
              <strong>{step}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="summary-grid">
        <Metric label="Active projects" value={projects.length.toString()} />
        <Metric label="Needs review" value={attentionCount.toString()} />
        <Metric label="Strongest idea" value={strongestProject ? `${strongestProject.confidence}%` : "--"} />
        <Metric label="Mock mode" value="On" />
      </section>

      <section className="panel">
        <PanelHeader title="What needs attention" meta="Work queue" />
        <div className="attention-list">
          {projects.slice(0, 4).map((project) => (
            <button key={project.id} type="button" className="attention-row" onClick={() => onNavigate(`/projects/${project.id}`)}>
              <div>
                <strong>{project.name}</strong>
                <span>{nextAction(project)}</span>
              </div>
              <Status tone={project.health}>{stageLabel(project.stage)}</Status>
            </button>
          ))}
        </div>
      </section>

      {strongestProject && (
        <section className="split-band">
          <div>
            <h2>Current strongest project</h2>
            <p>{strongestProject.currentHypothesis.statement}</p>
          </div>
          <div className="band-actions">
            <button type="button" onClick={() => onNavigate(`/projects/${strongestProject.id}/validate`)}>Open validation</button>
            <button type="button" onClick={() => void onRunResearch(strongestProject.id)}>Run mock research</button>
          </div>
        </section>
      )}
    </div>
  );
}

function ProjectsPage({ projects, onCreate, onOpen, error }: { projects: BusinessProject[]; onCreate: (draft: ProjectDraft) => Promise<void>; onOpen: (id: string) => void; error: string | null }) {
  return (
    <div className="projects-layout">
      <NewProjectForm onCreate={onCreate} error={error} />
      <section className="panel">
        <PanelHeader title="Business projects" meta={`${projects.length} scenarios`} />
        <div className="project-table">
          {projects.map((project) => (
            <button type="button" key={project.id} className="project-row" onClick={() => onOpen(project.id)}>
              <div>
                <strong>{project.name}</strong>
                <span>{project.targetCustomer}</span>
              </div>
              <Status tone={project.health}>{decisionLabel(project.decision)}</Status>
              <span className="num">{project.confidence}%</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}

function NewProjectForm({ onCreate, error }: { onCreate: (draft: ProjectDraft) => Promise<void>; error: string | null }) {
  const [idea, setIdea] = useState("AI invoice reconciliation for construction finance teams");
  const [targetCustomer, setTargetCustomer] = useState("Regional construction companies with 50-500 employees");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const canSubmit = idea.trim().length >= 8 && targetCustomer.trim().length >= 4 && !isSubmitting;

  async function submit() {
    if (!canSubmit) return;
    setIsSubmitting(true);
    try {
      await onCreate({ idea, targetCustomer });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <section className="panel create-panel">
      <PanelHeader title="Create a business idea" meta="Synthetic setup" />
      <div className="form-grid">
        <label>
          <span>Business idea</span>
          <textarea
            value={idea}
            onChange={(event) => setIdea(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") void submit();
            }}
          />
        </label>
        <label>
          <span>Target customer</span>
          <input
            value={targetCustomer}
            onChange={(event) => setTargetCustomer(event.target.value)}
            onKeyDown={(event) => {
              if ((event.ctrlKey || event.metaKey) && event.key === "Enter") void submit();
            }}
          />
        </label>
        {error && <p className="error-line"><AlertCircle size={14} /> {error}</p>}
        <button type="button" className="primary-action" disabled={!canSubmit} onClick={() => void submit()}>
          {isSubmitting ? <Loader2 className="spin" size={16} /> : <ArrowRight size={16} />} Create mock project
        </button>
      </div>
    </section>
  );
}

function ProjectPage({
  project,
  tab,
  isWorking,
  onNavigate,
  onRunResearch,
  onApproveCampaign,
  onCreateBranch,
  onLaunchMarketingExperiment,
  onNotice,
}: {
  project: BusinessProject;
  tab: ProjectTab;
  isWorking: boolean;
  onNavigate: (path: string) => void;
  onRunResearch: (projectId: string) => Promise<BusinessProject>;
  onApproveCampaign: (projectId: string, campaignId: string) => Promise<BusinessProject>;
  onCreateBranch: (projectId: string) => Promise<BusinessProject>;
  onLaunchMarketingExperiment: (projectId: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}) {
  return (
    <div className="project-stack">
      <section className="project-header">
        <div>
          <Status tone={project.health}>{stageLabel(project.stage)}</Status>
          <h1>{project.name}</h1>
          <p>{project.currentHypothesis.statement}</p>
        </div>
        <div className="decision-card">
          <span>Decision state</span>
          <strong>{decisionLabel(project.decision)}</strong>
          <small>Confidence is an inspectable model signal, not objective truth.</small>
        </div>
      </section>

      <nav className="tab-bar" aria-label="Project sections">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            className={item.id === tab ? "is-active" : ""}
            onClick={() => onNavigate(`/projects/${project.id}${item.id === "overview" ? "" : `/${item.id}`}`)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {tab === "overview" && <Overview project={project} isWorking={isWorking} onRunResearch={onRunResearch} onNotice={onNotice} />}
      {tab === "research" && <Research project={project} />}
      {tab === "evidence" && <EvidenceLedger project={project} />}
      {tab === "validate" && <Validate project={project} isWorking={isWorking} onApproveCampaign={onApproveCampaign} onNotice={onNotice} />}
      {tab === "branches" && <Branches project={project} isWorking={isWorking} onCreateBranch={onCreateBranch} onNotice={onNotice} />}
      {tab === "diagnosis" && <Diagnosis project={project} isWorking={isWorking} onLaunchMarketingExperiment={onLaunchMarketingExperiment} onNotice={onNotice} />}
      {tab === "history" && <History project={project} />}
    </div>
  );
}

function Overview({ project, isWorking, onRunResearch, onNotice }: { project: BusinessProject; isWorking: boolean; onRunResearch: (id: string) => Promise<BusinessProject>; onNotice: (message: string) => void }) {
  return (
    <div className="workspace-stack">
      <section className="summary-grid">
        <Metric label="Overall confidence" value={`${project.confidence}%`} />
        <Metric label="Evidence items" value={project.evidence.length.toString()} />
        <Metric label="Experiments" value={project.experiments.length.toString()} />
        <Metric label="Branches" value={project.branches.length.toString()} />
      </section>
      <section className="split-band">
        <div>
          <h2>Next recommended action</h2>
          <p>{nextAction(project)}</p>
        </div>
        <button
          type="button"
          disabled={isWorking}
          onClick={() => void onRunResearch(project.id).then(() => onNotice("Mock research updated. No external search was called."))}
        >
          {isWorking ? <Loader2 className="spin" size={15} /> : <Sparkles size={15} />} Run mock research
        </button>
      </section>
      <EvidenceStrength scores={project.evidenceStrength} />
    </div>
  );
}

function Research({ project }: { project: BusinessProject }) {
  return (
    <div className="research-grid">
      <ResearchPanel title="Market" rows={[project.market.description, `Maturity: ${project.market.maturity}`, `Trend: ${project.market.trendDirection}`, ...project.market.signals]} />
      <ResearchPanel title="Customer" rows={[project.customer.icp, `Buyer: ${project.customer.buyer}`, `User: ${project.customer.user}`, ...project.customer.pains]} />
      <ResearchPanel title="Economics" rows={[...project.economics.pricingHypotheses, project.economics.estimatedCac, project.economics.usageCost]} />
      <section className="panel">
        <PanelHeader title="Competitors" meta={`${project.competitors.length} profiles`} />
        <div className="card-list">
          {project.competitors.length === 0 && <p className="muted">No competitor fixtures yet. Run mock research or attach future backend research.</p>}
          {project.competitors.map((competitor) => (
            <article className="data-card" key={competitor.id}>
              <div className="row-between">
                <strong>{competitor.name}</strong>
                <Status tone={competitor.threatLevel === "high" ? "weak" : "promising"}>{competitor.dataStatus}</Status>
              </div>
              <p>{competitor.positioning}</p>
              <small>{competitor.differentiationOpportunities.join(" / ")}</small>
            </article>
          ))}
        </div>
      </section>
      <section className="panel">
        <PanelHeader title="Risks" meta={`${project.risks.length} open`} />
        <div className="card-list">
          {project.risks.map((risk) => (
            <article className="data-card" key={risk.id}>
              <div className="row-between">
                <strong>{risk.title}</strong>
                <Status tone={risk.severity === "critical" || risk.severity === "high" ? "weak" : "unknown"}>{risk.category}</Status>
              </div>
              <p>{risk.mitigation}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

function EvidenceLedger({ project }: { project: BusinessProject }) {
  return (
    <section className="panel">
      <PanelHeader title="Claims and evidence" meta="Provenance visible" />
      <div className="ledger">
        {project.claims.length === 0 && <EmptyInline text="No evidence-backed claims yet. This project needs interviews, replies, analytics, or user-supplied sources." />}
        {project.claims.map((claim) => (
          <article className="ledger-row" key={claim.id}>
            <div>
              <strong>{claim.text}</strong>
              <span>{claim.assumptionType.replaceAll("_", " ")} · {claim.confidence}% confidence</span>
            </div>
            <Status tone={claim.status === "verified" ? "strong" : claim.status === "synthetic" ? "unknown" : "promising"}>{claim.status.replaceAll("_", " ")}</Status>
            <div className="evidence-nested">
              {claim.evidenceIds.map((id) => {
                const evidence = project.evidence.find((item) => item.id === id);
                const source = evidence ? project.sources.find((item) => item.id === evidence.sourceId) : undefined;
                return evidence ? (
                  <div key={id}>
                    <BookOpen size={14} />
                    <span>{evidence.summary}</span>
                    <small>{source?.title ?? "Unknown source"} · {evidence.status.replaceAll("_", " ")}</small>
                  </div>
                ) : null;
              })}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function Validate({ project, isWorking, onApproveCampaign, onNotice }: { project: BusinessProject; isWorking: boolean; onApproveCampaign: (projectId: string, campaignId: string) => Promise<BusinessProject>; onNotice: (message: string) => void }) {
  return (
    <div className="workspace-stack">
      <section className="split-band">
        <div>
          <h2>Validation router</h2>
          <p>{project.validationRoute.strategy}</p>
          <div className="chip-row">{project.validationRoute.recommendedTests.map((test) => <span key={test}>{test}</span>)}</div>
        </div>
        <Status tone="promising">{project.validationRoute.label}</Status>
      </section>

      {project.icp && (
        <section className="panel">
          <PanelHeader title="Editable ICP preview" meta="B2B route" />
          <div className="icp-grid">
            <Metric label="Company size" value={project.icp.companySize} />
            <Metric label="Geography" value={project.icp.geography} />
            <Metric label="Buyer" value={project.icp.buyerRole} />
            <Metric label="Revenue" value={project.icp.revenueRange} />
          </div>
          <p className="panel-copy">{project.icp.likelyPain}</p>
        </section>
      )}

      {project.prospects.length > 0 && (
        <section className="panel">
          <PanelHeader title="Prospect validation workspace" meta="Not a CRM" />
          <div className="project-table">
            {project.prospects.map((prospect) => (
              <div className="project-row static" key={prospect.id}>
                <div>
                  <strong>{prospect.company}</strong>
                  <span>{prospect.reasonForFit}</span>
                </div>
                <Status tone={prospect.state === "rejected" ? "weak" : prospect.state === "needs_review" ? "unknown" : "promising"}>{prospect.state.replaceAll("_", " ")}</Status>
                <span className="num">{prospect.fitScore}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {project.campaigns.map((campaign) => (
        <section className="panel" key={campaign.id}>
          <PanelHeader title="Outreach batch approval" meta={campaign.status} />
          <div className="campaign-grid">
            <div>
              <strong>{campaign.name}</strong>
              <p>{campaign.valueProposition}</p>
              <small>Ask: {campaign.ask}</small>
            </div>
            <div className="review-columns">
              <Metric label="Ready" value={campaign.readyProspectIds.length.toString()} />
              <Metric label="Needs review" value={campaign.needsReviewProspectIds.length.toString()} />
              <Metric label="Rejected" value={campaign.rejectedProspectIds.length.toString()} />
            </div>
          </div>
          <button
            type="button"
            className="primary-action"
            disabled={isWorking || campaign.status === "approved"}
            onClick={() => void onApproveCampaign(project.id, campaign.id).then(() => onNotice("Mock batch approved. Future backend will send and track replies."))}
          >
            <MailCheck size={16} /> {campaign.status === "approved" ? "Batch approved" : "Approve ready batch"}
          </button>
        </section>
      ))}

      {project.landingPages.map((page) => (
        <section className="landing-preview" key={page.id}>
          <div>
            <Status tone="unknown">{page.state.replaceAll("_", " ")}</Status>
            <h2>{page.headline}</h2>
            <p>{page.subheadline}</p>
            <button type="button">{page.cta}</button>
          </div>
          <aside>
            <strong>Experiment hypothesis</strong>
            <span>{page.hypothesis}</span>
            <small>{page.pricingSignal}</small>
          </aside>
        </section>
      ))}

      <section className="panel">
        <PanelHeader title="Reply analysis" meta="Mock aggregation" />
        <div className="summary-grid compact">
          {project.replyInsights.length === 0 && <EmptyInline text="No replies yet. Future integrations will convert replies into evidence." />}
          {project.replyInsights.map((reply) => (
            <Metric key={reply.id} label={reply.label.replaceAll("_", " ")} value={reply.count.toString()} />
          ))}
        </div>
      </section>
    </div>
  );
}

function Branches({ project, isWorking, onCreateBranch, onNotice }: { project: BusinessProject; isWorking: boolean; onCreateBranch: (projectId: string) => Promise<BusinessProject>; onNotice: (message: string) => void }) {
  return (
    <section className="panel">
      <PanelHeader title="Business tree" meta={`${project.branches.length} branches`} />
      <div className="branch-tree">
        {project.branches.map((branch) => (
          <article className="branch-node" key={branch.id}>
            <GitBranch size={16} />
            <div>
              <strong>{branch.name}</strong>
              <span>{branch.reason}</span>
              <small>{branch.assumptionsChanged.join(" / ") || "Original assumptions"}</small>
            </div>
            <Status tone={branch.status === "rejected" ? "weak" : branch.status === "promoted" ? "strong" : "promising"}>{branch.status}</Status>
          </article>
        ))}
      </div>
      <button type="button" className="primary-action" disabled={isWorking} onClick={() => void onCreateBranch(project.id).then(() => onNotice("Mock branch created for comparison."))}>
        <GitBranch size={16} /> Create branch
      </button>
    </section>
  );
}

function Diagnosis({ project, isWorking, onLaunchMarketingExperiment, onNotice }: { project: BusinessProject; isWorking: boolean; onLaunchMarketingExperiment: (projectId: string) => Promise<BusinessProject>; onNotice: (message: string) => void }) {
  return (
    <div className="workspace-stack">
      <section className="panel">
        <PanelHeader title="Business diagnosis" meta="Post-launch learning" />
        <div className="summary-grid compact">
          {project.metrics.length === 0 && <EmptyInline text="No launch metrics yet. Add analytics later to diagnose activation, conversion, revenue, churn, and retention." />}
          {project.metrics.map((metric) => <Metric key={metric.label} label={metric.label} value={metric.value} />)}
        </div>
      </section>
      <section className="panel">
        <PanelHeader title="Marketing iterations" meta={`${project.marketingIterations.length} drafted`} />
        <div className="card-list">
          {project.marketingIterations.length === 0 && <EmptyInline text="No positioning iteration yet." />}
          {project.marketingIterations.map((iteration) => (
            <article className="data-card" key={iteration.id}>
              <small>Old: {iteration.previousMessage}</small>
              <strong>{iteration.headline}</strong>
              <p>{iteration.valueProposition}</p>
              <span>{iteration.conclusion}</span>
            </article>
          ))}
        </div>
        <button type="button" className="primary-action" disabled={isWorking} onClick={() => void onLaunchMarketingExperiment(project.id).then(() => onNotice("New mock validation experiment launched."))}>
          <Beaker size={16} /> Launch validation experiment
        </button>
      </section>
    </div>
  );
}

function History({ project }: { project: BusinessProject }) {
  return (
    <section className="panel">
      <PanelHeader title="Project timeline" meta={`${project.timeline.length} events`} />
      <div className="timeline">
        {project.timeline.map((event) => (
          <article key={event.id}>
            <span>{new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(event.timestamp))}</span>
            <div>
              <strong>{event.label}</strong>
              <p>{event.detail}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

function SettingsPage({ tier, onSetTier, onReset }: { tier: SubscriptionTier; onSetTier: (tier: SubscriptionTier) => Promise<void>; onReset: () => Promise<void> }) {
  return (
    <div className="workspace-stack">
      <section className="panel">
        <PanelHeader title="Subscription surfaces" meta="Contextual preview" />
        <div className="tier-grid">
          {(["free", "builder", "pro", "team"] as SubscriptionTier[]).map((item) => (
            <button key={item} type="button" className={tier === item ? "tier-card is-active" : "tier-card"} onClick={() => void onSetTier(item)}>
              <strong>{item}</strong>
              <span>{tierCopy(item)}</span>
            </button>
          ))}
        </div>
      </section>
      <section className="split-band">
        <div>
          <h2>Mock data controls</h2>
          <p>Reset the seeded project scenarios and in-browser subscription state.</p>
        </div>
        <button type="button" onClick={() => void onReset()}>Reset mock workspace</button>
      </section>
    </div>
  );
}

function CommandPalette({ isOpen, projects, onClose, onNavigate }: { isOpen: boolean; projects: BusinessProject[]; onClose: () => void; onNavigate: (path: string) => void }) {
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const actions = useMemo(
    () =>
      [
        { label: "Go home", path: "/" },
        { label: "Open projects", path: "/projects" },
        { label: "Open settings", path: "/settings" },
        ...projects.map((project) => ({ label: project.name, path: `/projects/${project.id}` })),
      ].filter((item) => item.label.toLowerCase().includes(query.toLowerCase())),
    [projects, query],
  );

  useEffect(() => {
    if (!isOpen) return;
    setQuery("");
    setSelectedIndex(0);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setSelectedIndex((index) => Math.min(actions.length - 1, index + 1));
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        setSelectedIndex((index) => Math.max(0, index - 1));
      }
      if (event.key === "Enter" && actions[selectedIndex]) {
        onNavigate(actions[selectedIndex].path);
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [actions, isOpen, onClose, onNavigate, selectedIndex]);

  if (!isOpen) return null;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div className="command-card">
        <div className="command-input">
          <Search size={18} />
          <input ref={inputRef} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects and routes" />
          <kbd>Esc</kbd>
        </div>
        <div className="command-results">
          {actions.map((action, index) => (
            <button
              key={action.path}
              type="button"
              className={index === selectedIndex ? "is-selected" : ""}
              onMouseEnter={() => setSelectedIndex(index)}
              onClick={() => {
                onNavigate(action.path);
                onClose();
              }}
            >
              <span>{action.label}</span>
              <ChevronRight size={14} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function EvidenceStrength({ scores }: { scores: BusinessProject["evidenceStrength"] }) {
  return (
    <section className="panel">
      <PanelHeader title="Evidence strength" meta="Inspectable dimensions" />
      <div className="score-list">
        {scores.map((score) => (
          <div key={`${score.dimension}-${score.unresolvedQuestion}`} className="score-row">
            <div>
              <strong>{score.dimension.replaceAll("_", " ")}</strong>
              <span>{score.unresolvedQuestion}</span>
            </div>
            <div className="score-meter"><i style={{ width: `${score.score}%` }} /></div>
            <b>{score.score}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

function ResearchPanel({ title, rows }: { title: string; rows: string[] }) {
  return (
    <section className="panel">
      <PanelHeader title={title} meta={`${rows.length} signals`} />
      <div className="bullet-list">{rows.map((row) => <p key={row}>{row}</p>)}</div>
    </section>
  );
}

function PanelHeader({ title, meta }: { title: string; meta?: string }) {
  return (
    <header className="panel-header">
      <h2>{title}</h2>
      {meta && <span>{meta}</span>}
    </header>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Status({ tone, children }: { tone: "unknown" | "weak" | "promising" | "strong"; children: React.ReactNode }) {
  return <span className={`status status-${tone}`}>{children}</span>;
}

function NavButton({ active, icon, children, onClick }: { active: boolean; icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" className={active ? "nav-item is-active" : "nav-item"} onClick={onClick}>
      {icon} {children}
    </button>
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
      <button type="button" onClick={onAction}>{action}</button>
    </section>
  );
}

function EmptyInline({ text }: { text: string }) {
  return <p className="empty-inline">{text}</p>;
}

function parseRoute(pathname: string): Route {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return { name: "home" };
  if (segments[0] === "projects" && segments[1]) {
    const tab = tabs.some((item) => item.id === segments[2]) ? (segments[2] as ProjectTab) : "overview";
    return { name: "project", projectId: segments[1], tab };
  }
  if (segments[0] === "projects") return { name: "projects" };
  if (segments[0] === "settings") return { name: "settings" };
  return { name: "home" };
}

function decisionLabel(decision: DecisionState) {
  return decision.replaceAll("_", " ").toUpperCase();
}

function stageLabel(stage: ProjectStage) {
  return stage.replaceAll("_", " ");
}

function nextAction(project: BusinessProject) {
  if (project.decision === "build") return "Build a narrow version backed by the strongest evidence.";
  if (project.decision === "pivot") return "Compare branches and test a sharper positioning before building more.";
  if (project.decision === "test_demand") return "Run the recommended validation test and inspect replies as evidence.";
  if (project.evidence.length === 0) return "Collect direct customer evidence before trusting the idea.";
  return "Resolve the biggest remaining unknown.";
}

function tierCopy(tier: SubscriptionTier) {
  if (tier === "free") return "Basic research and limited synthetic scenarios.";
  if (tier === "builder") return "Landing pages, experiments, exports, and deeper research.";
  if (tier === "pro") return "Demand validation, prospects, outreach, and reply analysis.";
  return "Shared workspaces, collaboration, and client workflows.";
}

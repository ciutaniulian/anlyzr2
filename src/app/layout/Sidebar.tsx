import {
  Activity,
  Boxes,
  CheckCircle2,
  ChevronDown,
  FileText,
  GitBranch,
  Home,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
} from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import type { Subscription } from "../../domain/subscription";
import type { Route } from "../routes";

interface SidebarProps {
  route: Route;
  projects: BusinessProject[];
  activeProject?: BusinessProject;
  subscription: Subscription | null;
  isNavOpen: boolean;
  onNavigate: (path: string) => void;
  onCommandOpen?: () => void;
}

export function Sidebar({
  route,
  projects,
  activeProject,
  subscription,
  isNavOpen,
  onNavigate,
  onCommandOpen,
}: SidebarProps) {
  const creditsRemaining = subscription?.creditsRemaining ?? 850;
  const creditsTotal = subscription?.creditsTotal ?? 1000;
  const creditPercent = Math.round((creditsRemaining / creditsTotal) * 100);

  // Target project resolution outside JSX
  const currentProject = activeProject || (route.name === "project" ? projects.find((p) => p.id === route.projectId) : undefined);

  return (
    <aside className={`sidebar ${isNavOpen ? "is-open" : ""}`} aria-label="Workspace navigation">
      {/* Top Brand & Workspace Switcher */}
      <div className="sidebar-header-wrapper">
        <button
          type="button"
          className="workspace-switcher"
          onClick={() => onNavigate("/settings")}
          aria-label="Switch workspace or view settings"
        >
          <div className="workspace-switcher-brand">
            <div className="workspace-logo-mark">A</div>
            <div className="workspace-switcher-info">
              <span className="workspace-title">Analyzr OS</span>
              <small className="workspace-subtitle">Validation Workspace</small>
            </div>
          </div>
          <ChevronDown size={14} style={{ opacity: 0.6 }} />
        </button>
      </div>

      {/* Primary Workspace Nav (Pinned) */}
      <nav className="nav-list sidebar-nav-primary" aria-label="Primary workspace pages">
        <button
          type="button"
          className={route.name === "home" ? "nav-item is-active" : "nav-item"}
          onClick={() => onNavigate("/")}
        >
          <Home size={16} /> Dashboard
        </button>
        <button
          type="button"
          className={route.name === "projects" ? "nav-item is-active" : "nav-item"}
          onClick={() => onNavigate("/projects")}
        >
          <Boxes size={16} /> Business Scenarios
        </button>
        <button
          type="button"
          className="nav-item"
          onClick={() => onCommandOpen?.()}
          aria-label="Open search command palette"
        >
          <Search size={16} /> Search <kbd className="kbd-badge">Ctrl K</kbd>
        </button>
      </nav>

      {/* Validation Suite Section (Active project tools or prompt to select scenario) */}
      <section className="sidebar-section" aria-label="Validation Suite">
        <header className="sidebar-section-header">
          <span>{currentProject ? `Active: ${currentProject.name}` : "Validation Tools"}</span>
        </header>

        <div className="sidebar-project-suite">
          {currentProject ? (
            <>
              <button
                type="button"
                className={route.name === "project" && route.tab === "overview" ? "nav-item is-active" : "nav-item"}
                onClick={() => onNavigate(`/projects/${currentProject.id}`)}
              >
                <Activity size={15} /> Overview <kbd className="kbd-badge" style={{ marginLeft: "auto", opacity: 0.7 }}>1</kbd>
              </button>
              <button
                type="button"
                className={route.name === "project" && route.tab === "research" ? "nav-item is-active" : "nav-item"}
                onClick={() => onNavigate(`/projects/${currentProject.id}/research`)}
              >
                <Sparkles size={15} /> Market Research <kbd className="kbd-badge" style={{ marginLeft: "auto", opacity: 0.7 }}>2</kbd>
              </button>
              <button
                type="button"
                className={route.name === "project" && route.tab === "evidence" ? "nav-item is-active" : "nav-item"}
                onClick={() => onNavigate(`/projects/${currentProject.id}/evidence`)}
              >
                <CheckCircle2 size={15} /> Evidence Ledger <kbd className="kbd-badge" style={{ marginLeft: "auto", opacity: 0.7 }}>3</kbd>
              </button>
              <button
                type="button"
                className={route.name === "project" && route.tab === "validate" ? "nav-item is-active" : "nav-item"}
                onClick={() => onNavigate(`/projects/${currentProject.id}/validate`)}
              >
                <Users size={15} /> Validation Suite <kbd className="kbd-badge" style={{ marginLeft: "auto", opacity: 0.7 }}>4</kbd>
              </button>
              <button
                type="button"
                className={route.name === "project" && route.tab === "branches" ? "nav-item is-active" : "nav-item"}
                onClick={() => onNavigate(`/projects/${currentProject.id}/branches`)}
              >
                <GitBranch size={15} /> Hypothesis Branches <kbd className="kbd-badge" style={{ marginLeft: "auto", opacity: 0.7 }}>5</kbd>
              </button>
              <button
                type="button"
                className={route.name === "project" && route.tab === "diagnosis" ? "nav-item is-active" : "nav-item"}
                onClick={() => onNavigate(`/projects/${currentProject.id}/diagnosis`)}
              >
                <ShieldAlert size={15} /> Business Health <kbd className="kbd-badge" style={{ marginLeft: "auto", opacity: 0.7 }}>6</kbd>
              </button>
              <button
                type="button"
                className={route.name === "project" && route.tab === "history" ? "nav-item is-active" : "nav-item"}
                onClick={() => onNavigate(`/projects/${currentProject.id}/history`)}
              >
                <FileText size={15} /> Event History <kbd className="kbd-badge" style={{ marginLeft: "auto", opacity: 0.7 }}>7</kbd>
              </button>
            </>
          ) : (
            <div className="sidebar-no-active-project" style={{ padding: "10px 12px", background: "var(--surface-subtle)", borderRadius: "var(--radius)", border: "1px dashed var(--line)" }}>
              <small style={{ color: "var(--muted)", display: "block", marginBottom: "8px", fontSize: "11.5px" }}>
                Select a business scenario to unlock detailed validation tools
              </small>
              <button
                type="button"
                className="nav-item"
                onClick={() => onNavigate("/projects")}
                style={{ background: "var(--surface-solid)", border: "1px solid var(--line)", justifyContent: "center" }}
              >
                <Boxes size={14} /> Browse Scenarios
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Business Scenarios Recents */}
      <section className="sidebar-section" aria-label="Recent Scenarios">
        <header className="sidebar-section-header">
          <span>Recent Scenarios</span>
          <button
            type="button"
            className="sidebar-section-action"
            onClick={() => onNavigate("/projects")}
          >
            View all
          </button>
        </header>

        <div className="project-list">
          {projects.length > 0 ? (
            projects.slice(0, 5).map((project) => (
              <button
                type="button"
                key={project.id}
                className={activeProject?.id === project.id ? "project-link is-active" : "project-link"}
                onClick={() => onNavigate(`/projects/${project.id}`)}
              >
                <div>
                  <span>{project.name}</span>
                  <small>
                    {project.decision ? project.decision.replaceAll("_", " ").toUpperCase() : "DRAFT"} · {project.confidence ?? 0}%
                  </small>
                </div>
              </button>
            ))
          ) : (
            <div className="empty-inline" style={{ padding: "8px 10px", fontSize: "12px", color: "var(--muted)" }}>
              No recent scenarios yet
            </div>
          )}
        </div>
      </section>

      {/* Subscription & User Profile Footer */}
      <footer className="sidebar-footer">
        <button
          type="button"
          className="subscription-card"
          onClick={() => onNavigate("/settings")}
          aria-label="View subscription plan and credits"
        >
          <div className="subscription-row">
            <span className="subscription-plan-title">
              {subscription?.tier ?? "pro"} Plan
            </span>
            <strong className="subscription-credits-count">
              {creditsRemaining}/{creditsTotal} credits
            </strong>
          </div>
          <div className="subscription-meter-bar">
            <div
              className="subscription-meter-fill"
              style={{ width: `${creditPercent}%` }}
            />
          </div>
        </button>

        {/* User Profile & Settings Quick Action */}
        <div className="user-profile-bar">
          <div className="user-profile-info">
            <div className="user-avatar">A</div>
            <div>
              <strong className="user-name">Analyzr Demo</strong>
              <span className="user-workspace-tag">Validation Workspace</span>
            </div>
          </div>
          <button
            type="button"
            className="settings-icon-button"
            onClick={() => onNavigate("/settings")}
            title="Settings & Entitlements"
            aria-label="Settings and Entitlements"
          >
            <Settings size={15} />
          </button>
        </div>
      </footer>
    </aside>
  );
}


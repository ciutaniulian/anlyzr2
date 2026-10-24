import { Boxes, ChevronDown, Home, Search, Settings } from "lucide-react";
import type { Ref } from "react";
import type { BusinessProject } from "../../domain/project";
import type { AuthUser } from "../../domain/auth";
import type { Subscription } from "../../domain/subscription";
import type { Route } from "../routes";
import { DropdownSelect } from "../../components/ui/DropdownSelect";

interface SidebarProps {
  route: Route;
  projects: BusinessProject[];
  activeProject?: BusinessProject;
  subscription: Subscription | null;
  user?: AuthUser | null;
  isNavOpen: boolean;
  isMobile?: boolean;
  navRef?: Ref<HTMLElement>;
  onNavigate: (path: string) => void;
  onCommandOpen?: () => void;
}

export function Sidebar({
  route,
  projects,
  activeProject,
  subscription,
  user,
  isNavOpen,
  isMobile = false,
  navRef,
  onNavigate,
  onCommandOpen,
}: SidebarProps) {
  const creditsRemaining = subscription?.creditsRemaining ?? 25;
  const creditsTotal = subscription?.creditsTotal ?? 25;
  const creditPercent = creditsTotal > 0 ? Math.round((creditsRemaining / creditsTotal) * 100) : 0;

  // Target project resolution outside JSX
  const currentProject = activeProject || (route.name === "project" ? projects.find((p) => p.id === route.projectId) : undefined);

  return (
    <aside id="workspace-navigation" ref={navRef} className={`sidebar ${isNavOpen ? "is-open" : ""}`}
      aria-label="Workspace navigation" inert={isMobile && !isNavOpen}
      role={isMobile && isNavOpen ? "dialog" : undefined} aria-modal={isMobile && isNavOpen ? true : undefined}>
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
              <span className="workspace-title">Anlyzr OS</span>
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
          <Boxes size={16} /> Projects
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

      {/* The project itself is selected here; its sections live in the project page. */}
      <section className="sidebar-section" aria-label="Current project">
        <header className="sidebar-section-header">
          <span>{currentProject ? "Current project" : "Validation tools"}</span>
        </header>

        <div className="sidebar-project-suite">
          {currentProject ? (
            <div style={{ padding: "0 4px", minWidth: 0, width: "100%", boxSizing: "border-box" }}>
              <DropdownSelect
                ariaLabel="Switch project"
                value={currentProject.id}
                onChange={(projId) => onNavigate(`/projects/${projId}`)}
                variant="default"
                options={projects.map((p) => ({
                  value: p.id,
                  label: p.name,
                  badge: `${p.confidence ?? 35}%`,
                  badgeColor: (p.confidence ?? 35) >= 70 ? "#34c759" : "#0071e3",
                }))}
                footerAction={{
                  label: "Browse all scenarios",
                  icon: <Boxes size={14} />,
                  onClick: () => onNavigate("/projects"),
                }}
              />
            </div>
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

      {/* Keep the full recent-project list on global pages; project pages use the selector above. */}
      {!currentProject && <section className="sidebar-section" aria-label="Recent Projects">
        <header className="sidebar-section-header">
          <span>Recent Projects</span>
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
                className="project-link"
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
      </section>}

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
              {subscription?.tier ?? "free"} Plan
            </span>
            <strong className="subscription-credits-count">
              {creditsRemaining}/{creditsTotal} daily credits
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
            <div className="user-avatar">{user?.name?.charAt(0).toUpperCase() ?? "A"}</div>
            <div>
              <strong className="user-name">{user?.name ?? "Workspace"}</strong>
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

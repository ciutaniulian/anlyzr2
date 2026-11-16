import { Boxes, Home, Search, Settings, SlidersVertical } from "lucide-react";
import type { Ref } from "react";
import type { BusinessProject } from "../../domain/project";
import type { AuthUser } from "../../domain/auth";
import type { Subscription } from "../../domain/subscription";
import { LIFECYCLE_STAGES, getStageForTab, type Route } from "../routes";
import { decisionLabel } from "../../features/projects/projectCopy";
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
  onOpenIntegrations?: () => void;
  mcpConnectionsCount?: number;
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
  onOpenIntegrations,
  mcpConnectionsCount,
}: SidebarProps) {
  const isMac = typeof navigator !== "undefined" && /(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent);
  const modKey = isMac ? "⌘" : "Ctrl";
  const creditsRemaining = subscription?.creditsRemaining ?? 25;
  const creditsTotal = subscription?.creditsTotal ?? 25;
  const creditPercent = creditsTotal > 0 ? Math.round((creditsRemaining / creditsTotal) * 100) : 0;

  // Target project resolution outside JSX
  const currentProject =
    route.name === "project"
      ? activeProject || projects.find((p) => p.id === route.projectId)
      : undefined;
  const currentStage = route.name === "project" ? getStageForTab(route.tab) : undefined;

  return (
    <aside data-mobile-drawer="" id="workspace-navigation" ref={navRef} className={`sidebar ${isNavOpen ? "is-open" : ""}`}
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
          <Settings size={14} style={{ opacity: 0.6 }} />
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
          <Search size={16} /> Search <kbd className="kbd-badge">{modKey} K</kbd>
        </button>
      </nav>

      {/* The project itself is selected here; its sections live in the project page. */}
      <section className="sidebar-section" aria-label="Current project">
        <header className="sidebar-section-header">
          <span>{currentProject ? "Current project" : "Validation tools"}</span>
        </header>

        <div className="sidebar-project-suite">
          {currentProject ? (
            <>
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
                    label: "Browse all projects",
                    icon: <Boxes size={14} />,
                    onClick: () => onNavigate("/projects"),
                  }}
                />
              </div>

              <nav
                className="lifecycle-stage-pills"
                aria-label="Lifecycle stages"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  marginTop: "8px",
                }}
              >
                {LIFECYCLE_STAGES.map((stg, index) => {
                  const isStageActive = stg.id === currentStage;
                  let badge: string | null = null;
                  if (stg.id === "discovery") {
                    badge = `${currentProject.evidence?.length ?? 0} signals`;
                  } else if (stg.id === "validation") {
                    const activeCount = (currentProject.experiments ?? []).filter(
                      (e) => e.status === "running" || e.status === "needs_review"
                    ).length;
                    badge = activeCount ? `${activeCount} active` : null;
                  } else if (stg.id === "verdict") {
                    badge = decisionLabel(currentProject.decision);
                  }

                  return (
                    <button
                      key={stg.id}
                      type="button"
                      aria-current={isStageActive ? "step" : undefined}
                      aria-label={`${index + 1}. ${stg.shortLabel}`}
                      className={`press-spring ${isStageActive ? "is-active" : ""}`}
                      onClick={() =>
                        onNavigate(`/projects/${currentProject.id}${stg.defaultTab === "overview" ? "" : `/${stg.defaultTab}`}`)
                      }
                      style={{
                        width: "100%",
                        boxSizing: "border-box",
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        padding: "7px 8px",
                        fontSize: "12px",
                        borderRadius: "8px",
                        border: 0,
                        textAlign: "left",
                        background: isStageActive ? "var(--accent-soft, rgba(0, 113, 227, 0.08))" : "transparent",
                        color: isStageActive ? "var(--accent, #0071e3)" : "var(--muted)",
                        fontWeight: isStageActive ? 650 : 500,
                        cursor: "pointer",
                        transition: "all 140ms ease",
                        minWidth: 0,
                      }}
                    >
                      <span
                        style={{
                          flexShrink: 0,
                          display: "grid",
                          placeItems: "center",
                          width: "18px",
                          height: "18px",
                          borderRadius: "999px",
                          background: isStageActive ? "var(--accent)" : "var(--line)",
                          color: isStageActive ? "#ffffff" : "var(--muted)",
                          fontSize: "11px",
                          fontWeight: 700,
                        }}
                      >
                        {index + 1}
                      </span>
                      <span
                        style={{
                          flex: 1,
                          minWidth: 0,
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "flex-start",
                          gap: "2px",
                        }}
                      >
                        <span style={{ lineHeight: 1.25, wordBreak: "break-word" }}>{stg.label}</span>
                        {badge && (
                          <span
                            style={{
                              fontSize: "10.5px",
                              padding: "1px 6px",
                              borderRadius: "999px",
                              background: isStageActive ? "rgba(0, 113, 227, 0.12)" : "var(--line)",
                              color: isStageActive ? "var(--accent)" : "var(--muted)",
                              fontWeight: 600,
                            }}
                          >
                            {badge}
                          </span>
                        )}
                      </span>
                      <kbd
                        className="kbd-badge"
                        style={{ fontSize: "10px", padding: "1px 4px", opacity: 0.7, marginLeft: "auto", flexShrink: 0 }}
                      >
                        Ctrl {index + 1}
                      </kbd>
                    </button>
                  );
                })}
              </nav>
            </>
          ) : (
            <div className="sidebar-no-active-project" style={{ padding: "10px 12px", background: "var(--surface-subtle)", borderRadius: "var(--radius)", border: "1px dashed var(--line)" }}>
              <small style={{ color: "var(--muted)", display: "block", marginBottom: "8px", fontSize: "11.5px" }}>
                Select a project to unlock detailed validation tools
              </small>
              <button
                type="button"
                className="nav-item"
                onClick={() => onNavigate("/projects")}
                style={{ background: "var(--surface-solid)", border: "1px solid var(--line)", justifyContent: "center" }}
              >
                <Boxes size={14} /> Browse Projects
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
              No recent projects yet
            </div>
          )}
        </div>
      </section>}

      {/* Subscription & User Profile Footer */}
      <footer className="sidebar-footer">
        <button
          type="button"
          className="nav-item"
          onClick={() => {
            if (onOpenIntegrations) {
              onOpenIntegrations();
            } else {
              onNavigate("/settings");
            }
          }}
          aria-label="MCP connections"
          style={{
            fontSize: "12px",
            minHeight: "34px",
            marginBottom: "4px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "8px",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <strong style={{ fontWeight: 700, fontSize: "12.5px", color: "var(--ink)" }}>MCP</strong>
            <span
              style={{
                fontSize: "11px",
                padding: "1px 8px",
                borderRadius: "999px",
                border: "1px solid var(--line-strong)",
                color: "var(--muted)",
                background: "var(--surface-subtle)",
              }}
            >
              {typeof mcpConnectionsCount === "number"
                ? `${mcpConnectionsCount} ${mcpConnectionsCount === 1 ? "connection" : "connections"}`
                : "Connections"}
            </span>
          </span>
          <SlidersVertical size={14} aria-hidden="true" />
        </button>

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

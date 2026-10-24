import { ChevronRight, Plus, Search } from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import { LIFECYCLE_STAGES, projectTabs, type Route } from "../routes";
import { isDemoMode } from "../../services/serviceFactory";

interface TopStripProps {
  route: Route;
  project?: BusinessProject;
  onCommand: () => void;
  onCreate: () => void;
  onNavigate?: (path: string) => void;
}

export function TopStrip({ route, project, onCommand, onCreate, onNavigate }: TopStripProps) {
  const currentStageConfig =
    route.name === "project"
      ? LIFECYCLE_STAGES.find((s) => s.id === route.stage) ?? null
      : null;
  const currentTabLabel =
    route.name === "project"
      ? projectTabs.find((t) => t.id === route.tab)?.label ?? "Overview"
      : null;

  return (
    <header className="top-strip">
      <nav aria-label="Breadcrumb" style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px", flexWrap: "wrap", minWidth: 0 }}>
        <button
          type="button"
          onClick={() => onNavigate?.("/")}
          style={{ background: "none", border: 0, padding: 0, color: "var(--muted)", fontWeight: 500, cursor: "pointer", flexShrink: 0 }}
        >
          Workspace
        </button>

        {route.name === "home" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
            <strong style={{ color: "var(--ink)", fontWeight: 600 }}>Home</strong>
          </>
        )}

        {route.name === "projects" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
            <strong style={{ color: "var(--ink)", fontWeight: 600 }}>Business Scenarios</strong>
          </>
        )}

        {route.name === "settings" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
            <strong style={{ color: "var(--ink)", fontWeight: 600 }}>Settings</strong>
          </>
        )}

        {route.name === "project" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
            <button
              type="button"
              onClick={() => onNavigate?.("/projects")}
              style={{ background: "none", border: 0, padding: 0, color: "var(--muted)", fontWeight: 500, cursor: "pointer", flexShrink: 0 }}
            >
              Scenarios
            </button>
            <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
            <button
              type="button"
              onClick={() => project && onNavigate?.(`/projects/${project.id}`)}
              style={{
                background: "none",
                border: 0,
                padding: 0,
                color: "var(--muted)",
                fontWeight: 500,
                cursor: "pointer",
                maxWidth: "min(200px, 32vw)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                display: "inline-block",
                verticalAlign: "bottom",
              }}
            >
              {project?.name ?? "Project"}
            </button>

            {currentStageConfig && (
              <>
                <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
                <button
                  type="button"
                  onClick={() =>
                    project &&
                    onNavigate?.(
                      `/projects/${project.id}${
                        currentStageConfig.defaultTab === "overview" ? "" : `/${currentStageConfig.defaultTab}`
                      }`
                    )
                  }
                  style={{
                    background: "none",
                    border: 0,
                    padding: 0,
                    color: "var(--muted)",
                    fontWeight: 500,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  {currentStageConfig.label}
                </button>
              </>
            )}

            {currentTabLabel && (
              <>
                <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
                <strong style={{ color: "var(--ink)", fontWeight: 600, flexShrink: 0 }}>{currentTabLabel}</strong>
              </>
            )}
          </>
        )}

        {isDemoMode && <span
          style={{
            fontSize: "11.5px",
            fontWeight: 600,
            padding: "2px 7px",
            borderRadius: "12px",
            background: "rgba(0, 113, 227, 0.08)",
            color: "var(--accent)",
            border: "1px solid rgba(0, 113, 227, 0.16)",
            marginLeft: "6px",
          }}
          title="Running in synthetic mode with mock services"
        >
          DEMO
        </span>}
      </nav>

      <div className="top-actions">
        <button type="button" className="search-trigger" onClick={onCommand}>
          <Search size={15} />
          <span>Search projects or routes</span>
          <kbd>Ctrl K</kbd>
        </button>
        <button type="button" onClick={onCreate}>
          <Plus size={15} /> New idea
        </button>
      </div>
    </header>
  );
}

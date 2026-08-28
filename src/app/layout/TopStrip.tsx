import { ChevronRight, Plus, Search } from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import { projectTabs, type Route } from "../routes";

interface TopStripProps {
  route: Route;
  project?: BusinessProject;
  onCommand: () => void;
  onCreate: () => void;
  onNavigate?: (path: string) => void;
}

export function TopStrip({ route, project, onCommand, onCreate, onNavigate }: TopStripProps) {
  const currentTabLabel =
    route.name === "project"
      ? projectTabs.find((t) => t.id === route.tab)?.label ?? "Overview"
      : null;

  return (
    <header className="top-strip">
      <nav aria-label="Breadcrumb" style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "13px" }}>
        <button
          type="button"
          onClick={() => onNavigate?.("/")}
          style={{ background: "none", border: 0, padding: 0, color: "var(--muted)", fontWeight: 500, cursor: "pointer" }}
        >
          Workspace
        </button>

        {route.name === "home" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)" }} />
            <strong style={{ color: "var(--ink)", fontWeight: 600 }}>Home</strong>
          </>
        )}

        {route.name === "projects" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)" }} />
            <strong style={{ color: "var(--ink)", fontWeight: 600 }}>Business Scenarios</strong>
          </>
        )}

        {route.name === "settings" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)" }} />
            <strong style={{ color: "var(--ink)", fontWeight: 600 }}>Settings</strong>
          </>
        )}

        {route.name === "project" && (
          <>
            <ChevronRight size={13} style={{ color: "var(--faint)" }} />
            <button
              type="button"
              onClick={() => onNavigate?.("/projects")}
              style={{ background: "none", border: 0, padding: 0, color: "var(--muted)", fontWeight: 500, cursor: "pointer" }}
            >
              Scenarios
            </button>
            <ChevronRight size={13} style={{ color: "var(--faint)" }} />
            <button
              type="button"
              onClick={() => project && onNavigate?.(`/projects/${project.id}`)}
              style={{
                background: "none",
                border: 0,
                padding: 0,
                color: currentTabLabel ? "var(--muted)" : "var(--ink)",
                fontWeight: currentTabLabel ? 500 : 600,
                cursor: "pointer",
              }}
            >
              {project?.name ?? "Project"}
            </button>

            {currentTabLabel && (
              <>
                <ChevronRight size={13} style={{ color: "var(--faint)" }} />
                <strong style={{ color: "var(--ink)", fontWeight: 600 }}>{currentTabLabel}</strong>
              </>
            )}
          </>
        )}

        <span
          style={{
            fontSize: "10.5px",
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
        </span>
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



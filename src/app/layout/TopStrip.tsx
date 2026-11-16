import { ChevronRight, HelpCircle, Plus, Search, Zap } from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import type { Route } from "../routes";
import { isDemoMode } from "../../services/serviceFactory";

interface TopStripProps {
  route: Route;
  project?: BusinessProject;
  onCommand: () => void;
  onCreate: () => void;
  onNavigate?: (path: string) => void;
  onShortcuts?: () => void;
}

export function TopStrip({ route, project, onCommand, onCreate, onNavigate, onShortcuts }: TopStripProps) {
  const isMac = typeof navigator !== "undefined" && /(Mac|iPhone|iPod|iPad)/i.test(navigator.userAgent);
  const modKey = isMac ? "⌘" : "Ctrl";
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
            <strong style={{ color: "var(--ink)", fontWeight: 600 }}>Projects</strong>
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
              Projects
            </button>
            <ChevronRight size={13} style={{ color: "var(--faint)", flexShrink: 0 }} />
            <button
              type="button"
              onClick={() => project && onNavigate?.(`/projects/${project.id}`)}
              style={{
                background: "none",
                border: 0,
                padding: 0,
                color: "var(--ink)",
                fontWeight: 600,
                cursor: "pointer",
                maxWidth: "min(300px, 40vw)",
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
                display: "inline-block",
                verticalAlign: "bottom",
              }}
            >
              {project?.name ?? "Project"}
            </button>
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
          <kbd>{modKey} K</kbd>
        </button>

        {route.name === "project" && (
          <button
            type="button"
            className="quick-capture-trigger"
            onClick={() => {
              const pid = project?.id ?? route.projectId;
              onNavigate?.(`/projects/${pid}/evidence?quick=true`);
            }}
            title="Quick capture evidence (E)"
            aria-label="Quick capture evidence"
          >
            <Zap size={14} style={{ color: "var(--accent)" }} />
            <span>Capture</span>
            <kbd>E</kbd>
          </button>
        )}

        {onShortcuts && (
          <button
            type="button"
            className="shortcuts-trigger"
            onClick={onShortcuts}
            title="Keyboard shortcuts (?)"
            aria-label="Keyboard shortcuts"
          >
            <HelpCircle size={15} />
            <kbd>?</kbd>
          </button>
        )}

        <button type="button" onClick={onCreate}>
          <Plus size={15} /> New idea
        </button>
      </div>
    </header>
  );
}

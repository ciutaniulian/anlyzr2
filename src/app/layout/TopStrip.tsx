import { Plus, Search } from "lucide-react";
import type { BusinessProject } from "../../domain/project";
import type { Route } from "../routes";

interface TopStripProps {
  route: Route;
  project?: BusinessProject;
  onCommand: () => void;
  onCreate: () => void;
}

export function TopStrip({ route, project, onCommand, onCreate }: TopStripProps) {
  const title =
    route.name === "home"
      ? "Home"
      : route.name === "projects"
      ? "Projects"
      : route.name === "settings"
      ? "Settings"
      : project?.name ?? "Project";

  return (
    <header className="top-strip">
      <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <strong>{title}</strong>
        <span
          style={{
            fontSize: "11px",
            fontWeight: 600,
            padding: "2px 8px",
            borderRadius: "12px",
            background: "rgba(59, 130, 246, 0.1)",
            color: "var(--accent, #3b82f6)",
            border: "1px solid rgba(59, 130, 246, 0.2)",
          }}
          title="Running in synthetic mode with mock services"
        >
          DEMO
        </span>
      </div>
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


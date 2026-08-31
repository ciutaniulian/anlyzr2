import { useState } from "react";
import type { BusinessProject } from "../../domain/project";

interface HistoryViewProps {
  project: BusinessProject;
  onNavigate?: (path: string) => void;
}

type HistoryFilter = "all" | "research" | "evidence" | "experiment" | "outreach" | "branch" | "decision" | "diagnosis" | "autonomous_validation";

export function HistoryView({ project, onNavigate }: HistoryViewProps) {
  const [activeFilter, setActiveFilter] = useState<HistoryFilter>("all");

  const filteredTimeline = project.timeline.filter((event) => {
    if (activeFilter === "all") return true;
    return event.type === activeFilter;
  });

  function eventDestination(type: string): string {
    if (type === "research") return `/projects/${project.id}/research`;
    if (type === "evidence") return `/projects/${project.id}/evidence`;
    if (type === "experiment" || type === "outreach") return `/projects/${project.id}/validate`;
    if (type === "branch") return `/projects/${project.id}/branches`;
    if (type === "diagnosis") return `/projects/${project.id}/diagnosis`;
    if (type === "autonomous_validation") return `/projects/${project.id}`;
    return `/projects/${project.id}`;
  }

  return (
    <section className="panel">
      <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ margin: 0 }}>Timeline</h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>{filteredTimeline.length} of {project.timeline.length} events</span>
        </div>

        {/* Category Filters */}
        <div style={{ display: "flex", gap: "4px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px", flexWrap: "wrap" }}>
          {(["all", "research", "evidence", "experiment", "outreach", "branch", "diagnosis", "autonomous_validation", "decision"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setActiveFilter(cat)}
              style={{
                padding: "4px 10px",
                borderRadius: "6px",
                border: "none",
                fontSize: "11px",
                fontWeight: 600,
                textTransform: "uppercase",
                letterSpacing: "0.4px",
                background: activeFilter === cat ? "var(--surface)" : "transparent",
                color: activeFilter === cat ? "var(--ink)" : "var(--muted)",
                boxShadow: activeFilter === cat ? "0 1px 3px rgba(0,0,0,0.06)" : "none",
                cursor: "pointer",
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </header>

      <div className="timeline" style={{ padding: "16px 20px" }}>
        {filteredTimeline.length === 0 && (
          <p className="empty-inline" style={{ textAlign: "center", padding: "24px 0" }}>
            No events match this filter.
          </p>
        )}

        {filteredTimeline.map((event) => (
          <article
            key={event.id}
            onClick={() => onNavigate?.(eventDestination(event.type))}
            style={{ cursor: "pointer" }}
            title={`Navigate to ${event.type} section`}
          >
            <span>{new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(new Date(event.timestamp))}</span>
            <div>
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                {event.label}
                <span className="chip" style={{ fontSize: "9px", textTransform: "uppercase", padding: "1px 5px" }}>{event.type}</span>
              </strong>
              <p>{event.detail}</p>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

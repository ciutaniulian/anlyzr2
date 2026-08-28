import { useState } from "react";
import type { BusinessProject } from "../../domain/project";

interface HistoryViewProps {
  project: BusinessProject;
}

type HistoryFilter = "all" | "research" | "evidence" | "experiment" | "outreach" | "branch" | "decision";

export function HistoryView({ project }: HistoryViewProps) {
  const [activeFilter, setActiveFilter] = useState<HistoryFilter>("all");

  const filteredTimeline = project.timeline.filter((event) => {
    if (activeFilter === "all") return true;
    const labelLower = event.label.toLowerCase();
    if (activeFilter === "research") return labelLower.includes("research") || labelLower.includes("market");
    if (activeFilter === "evidence") return labelLower.includes("evidence") || labelLower.includes("claim");
    if (activeFilter === "experiment") return labelLower.includes("experiment") || labelLower.includes("landing");
    if (activeFilter === "outreach") return labelLower.includes("outreach") || labelLower.includes("campaign") || labelLower.includes("replies");
    if (activeFilter === "branch") return labelLower.includes("branch") || labelLower.includes("pivot");
    if (activeFilter === "decision") return labelLower.includes("verdict") || labelLower.includes("decision") || labelLower.includes("confidence");
    return true;
  });

  return (
    <section className="panel">
      <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
        <div>
          <h2 style={{ margin: 0 }}>Timeline</h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>{filteredTimeline.length} of {project.timeline.length} events</span>
        </div>

        {/* Category Filters */}
        <div style={{ display: "flex", gap: "4px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px", flexWrap: "wrap" }}>
          {(["all", "research", "evidence", "experiment", "outreach", "branch", "decision"] as const).map((cat) => (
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

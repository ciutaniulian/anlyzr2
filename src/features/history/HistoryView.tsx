import { useState } from "react";
import type { BusinessProject } from "../../domain/project";

interface HistoryViewProps {
  project: BusinessProject;
  onNavigate?: (path: string) => void;
}

const ALL_CATEGORIES = [
  "all",
  "research",
  "evidence",
  "experiment",
  "outreach",
  "branch",
  "diagnosis",
  "autonomous_validation",
  "decision",
] as const;

type HistoryFilter = (typeof ALL_CATEGORIES)[number];

const categoryLabels: Record<HistoryFilter, string> = {
  all: "All",
  research: "Research",
  evidence: "Evidence",
  experiment: "Experiments",
  outreach: "Outreach",
  branch: "Branches",
  diagnosis: "Diagnosis",
  autonomous_validation: "Autonomous Board",
  decision: "Decisions",
};

export function HistoryView({ project, onNavigate }: HistoryViewProps) {
  const [activeFilter, setActiveFilter] = useState<HistoryFilter>("all");

  const timeline = project.timeline ?? [];

  const categoryCounts = ALL_CATEGORIES.reduce((acc, cat) => {
    if (cat === "all") {
      acc[cat] = timeline.length;
    } else {
      acc[cat] = timeline.filter((event) => event.type === cat).length;
    }
    return acc;
  }, {} as Record<HistoryFilter, number>);

  const filteredTimeline = timeline.filter((event) => {
    if (activeFilter === "all") return true;
    return event.type === activeFilter;
  });

  function eventDestination(type: string): string {
    if (type === "research") return `/projects/${project.id}/research`;
    if (type === "evidence") return `/projects/${project.id}/evidence`;
    if (type === "experiment" || type === "outreach") return `/projects/${project.id}/validate`;
    if (type === "branch") return `/projects/${project.id}/branches`;
    if (type === "diagnosis") return `/projects/${project.id}/diagnosis`;
    if (type === "autonomous_validation") return `/projects/${project.id}/board`;
    return `/projects/${project.id}`;
  }

  // Dynamic filter pills: show "all" plus any category that has events (>0) or is active
  const visiblePills = ALL_CATEGORIES.filter(
    (cat) => cat === "all" || categoryCounts[cat] > 0 || cat === activeFilter
  );

  return (
    <section className="panel" aria-label="Project Timeline & History">
      <header className="panel-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "12px", padding: "16px 20px" }}>
        <div>
          <h2 style={{ margin: 0, fontSize: "16px" }}>Timeline</h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>
            {filteredTimeline.length} of {timeline.length} events
          </span>
        </div>

        {/* Dynamic Category Filters (F-14) */}
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <select
            aria-label="Filter timeline by category"
            value={activeFilter}
            onChange={(e) => setActiveFilter(e.target.value as HistoryFilter)}
            style={{
              padding: "5px 10px",
              borderRadius: "8px",
              border: "1px solid var(--line)",
              background: "var(--surface)",
              color: "var(--ink)",
              fontSize: "12px",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {ALL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {categoryLabels[cat]} ({categoryCounts[cat]})
              </option>
            ))}
          </select>

          <div style={{ display: "flex", gap: "4px", background: "var(--surface-subtle)", padding: "3px", borderRadius: "8px", flexWrap: "wrap" }}>
            {visiblePills.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={activeFilter === cat}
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
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <span>{cat}</span>
                <span className="tabular" style={{ fontSize: "10px", opacity: 0.75 }}>
                  ({categoryCounts[cat]})
                </span>
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="timeline" style={{ padding: "16px 20px" }}>
        {filteredTimeline.length === 0 && (
          <p className="empty-inline" style={{ textAlign: "center", padding: "24px 0" }}>
            No events match this filter.
          </p>
        )}

        {filteredTimeline.map((event) => {
          const parsedDate = event.timestamp ? new Date(event.timestamp) : null;
          const formattedDate =
            parsedDate && !Number.isNaN(parsedDate.getTime())
              ? new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" }).format(parsedDate)
              : "Recent";
          return (
            <article
              key={event.id}
              onClick={() => onNavigate?.(eventDestination(event.type))}
              style={{ cursor: "pointer" }}
              title={`Navigate to ${event.type} section`}
            >
              <span>{formattedDate}</span>
              <div>
                <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                  {event.label}
                  <span className="chip" style={{ fontSize: "9px", textTransform: "uppercase", padding: "1px 5px" }}>{event.type}</span>
                </strong>
                <p>{event.detail}</p>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

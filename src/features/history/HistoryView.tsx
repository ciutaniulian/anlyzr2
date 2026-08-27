import type { BusinessProject } from "../../domain/project";

interface HistoryViewProps {
  project: BusinessProject;
}

export function HistoryView({ project }: HistoryViewProps) {
  return (
    <section className="panel">
      <header className="panel-header">
        <h2>Project Timeline History</h2>
        <span>{project.timeline.length} events</span>
      </header>
      <div className="timeline" style={{ padding: "16px 20px" }}>
        {project.timeline.map((event) => (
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

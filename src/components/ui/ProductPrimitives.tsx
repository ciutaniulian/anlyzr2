import { ClipboardCheck, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

export function PanelHeader({ title, meta }: { title: string; meta?: string }) {
  return (
    <header className="panel-header">
      <h2>{title}</h2>
      {meta && <span>{meta}</span>}
    </header>
  );
}

export function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="metric">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

export function Status({ tone, children }: { tone: "unknown" | "weak" | "promising" | "strong"; children: ReactNode }) {
  return <span className={`status status-${tone}`}>{children}</span>;
}

export function LoadingState() {
  return (
    <div className="loading-state">
      <Loader2 className="spin" size={24} />
      <strong>Loading mock workspace</strong>
    </div>
  );
}

export function EmptyState({ title, text, action, onAction }: { title: string; text: string; action: string; onAction: () => void }) {
  return (
    <section className="empty-state">
      <ClipboardCheck size={24} />
      <h2>{title}</h2>
      <p>{text}</p>
      <button type="button" className="primary-action" onClick={onAction}>{action}</button>
    </section>
  );
}

export function EmptyInline({ text }: { text: string }) {
  return <p className="empty-inline">{text}</p>;
}

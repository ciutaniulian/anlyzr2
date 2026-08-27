import type { ReactNode } from "react";

interface PanelProps {
  title?: string;
  meta?: ReactNode;
  children: ReactNode;
  className?: string;
}

export function Panel({ title, meta, children, className = "" }: PanelProps) {
  return (
    <section className={`panel ${className}`}>
      {(title || meta) && (
        <header className="panel-header">
          {title && <h2>{title}</h2>}
          {meta}
        </header>
      )}
      {children}
    </section>
  );
}

import { Building2, DollarSign, Loader2, RefreshCw, ShieldAlert, Sparkles, TrendingUp, Users } from "lucide-react";
import type { BusinessProject } from "../../domain/project";

interface ResearchViewProps {
  project: BusinessProject;
  isWorking?: boolean;
  onRunResearch?: (projectId: string) => Promise<BusinessProject>;
  onNavigate?: (path: string) => void;
}

export function ResearchView({ project, isWorking, onRunResearch, onNavigate }: ResearchViewProps) {
  const hasResearchData = project.market.signals.length > 0 || project.competitors.length > 0;

  return (
    <div className="research-grid">
      {/* Synthetic Provenance Header */}
      <section className="panel" style={{ gridColumn: "1 / -1", padding: "12px 18px", background: "var(--surface-subtle)", borderRadius: "12px", border: "1px solid var(--line)" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px", fontSize: "12px", color: "var(--muted)" }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
            <Sparkles size={14} style={{ color: "var(--accent)" }} />
            <strong>Demo research</strong> - Market and competitor claims are synthetic.
          </span>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span className="status status-unknown" style={{ fontSize: "10px" }}>DEMO DATA</span>
            {onRunResearch && (
              <button
                type="button"
                className="primary-action"
                disabled={isWorking}
                style={{ fontSize: "11px", padding: "4px 10px", gap: "4px" }}
                onClick={() => void onRunResearch(project.id)}
              >
                {isWorking ? (
                  <>
                    <Loader2 className="spin" size={12} /> Running...
                  </>
                ) : (
                  <>
                    <RefreshCw size={12} /> {hasResearchData ? "Re-run mock research" : "Run mock research"}
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Market Intelligence */}
      <section className="panel">
        <header className="panel-header">
          <h2><TrendingUp size={16} /> Market</h2>
          <span>Segment score: {project.market.segmentAttractiveness}/100</span>
        </header>
        <div className="panel-body">
          <p style={{ fontSize: "14px", lineHeight: 1.5, margin: "0 0 16px 0" }}>{project.market.description}</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
            <div className="metric">
              <span>Maturity</span>
              <strong style={{ textTransform: "capitalize" }}>{project.market.maturity}</strong>
            </div>
            <div className="metric">
              <span>Trend</span>
              <strong style={{ textTransform: "capitalize" }}>{project.market.trendDirection}</strong>
            </div>
          </div>
          <div style={{ marginBottom: "12px" }}>
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              Key signals
            </strong>
            <ul style={{ margin: "6px 0 0 0", paddingLeft: "18px", fontSize: "13px" }}>
              {project.market.signals.map((signal) => (
                <li key={signal}>{signal}</li>
              ))}
            </ul>
          </div>
          {project.market.unresolvedQuestions.length > 0 && (
            <div style={{ background: "var(--surface)", padding: "12px", borderRadius: "6px", border: "1px solid var(--line)" }}>
              <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase", display: "block", marginBottom: "8px" }}>Open questions</strong>
              <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                {project.market.unresolvedQuestions.map((q) => (
                  <div key={q} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", fontSize: "13px" }}>
                    <span>• {q}</span>
                    <button
                      type="button"
                      style={{ background: "none", border: "none", padding: 0, fontSize: "11px", color: "var(--accent)", fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap" }}
                      onClick={() => onNavigate?.(`/projects/${project.id}/validate`)}
                    >
                      Test next &rarr;
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Customer Intelligence */}
      <section className="panel">
        <header className="panel-header">
          <h2><Users size={16} /> Customer</h2>
          <span className={`status status-${project.customer.urgency === "high" ? "strong" : "promising"}`}>
            {project.customer.urgency} urgency
          </span>
        </header>
        <div className="panel-body">
          <div style={{ marginBottom: "14px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>ICP</span>
            <p style={{ fontSize: "13px", fontWeight: 600, margin: "2px 0 0 0" }}>{project.customer.icp}</p>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "14px" }}>
            <div className="metric">
              <span>Buyer</span>
              <strong>{project.customer.buyer}</strong>
            </div>
            <div className="metric">
              <span>User</span>
              <strong>{project.customer.user}</strong>
            </div>
          </div>
          <div style={{ marginBottom: "12px" }}>
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase" }}>Pain points</strong>
            <ul style={{ margin: "4px 0 0 0", paddingLeft: "18px", fontSize: "13px" }}>
              {project.customer.pains.map((pain) => (
                <li key={pain}>{pain}</li>
              ))}
            </ul>
          </div>
          <div style={{ marginBottom: "12px" }}>
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase" }}>Willingness to pay</strong>
            <p style={{ fontSize: "13px", margin: "4px 0 0 0" }}>{project.customer.willingnessToPay}</p>
          </div>
        </div>
      </section>

      {/* Competitors */}
      <section className="panel">
        <header className="panel-header">
          <h2><Building2 size={16} /> Competitors</h2>
          <span>{project.competitors.length} profiles</span>
        </header>
        <div className="card-list">
          {project.competitors.length === 0 && (
            <p className="muted" style={{ padding: "16px 0", fontSize: "13px" }}>
              No competitors yet. Run research to add demo profiles.
            </p>
          )}
          {project.competitors.map((competitor) => (
            <article className="data-card" key={competitor.id}>
              <div className="row-between">
                <strong>{competitor.name}</strong>
                <span className={`status status-${competitor.threatLevel === "high" ? "weak" : "promising"}`}>
                  {competitor.dataStatus}
                </span>
              </div>
              <p style={{ fontSize: "13px", margin: "6px 0" }}>{competitor.positioning}</p>
              <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                <strong>Opportunities:</strong> {competitor.differentiationOpportunities.join(" / ")}
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Economics */}
      <section className="panel">
        <header className="panel-header">
          <h2><DollarSign size={16} /> Economics</h2>
          <span>Assumptions</span>
        </header>
        <div className="panel-body">
          <div className="summary-grid compact" style={{ marginBottom: "14px" }}>
            <div className="metric">
              <span>Est. CAC</span>
              <strong>{project.economics.estimatedCac}</strong>
            </div>
            <div className="metric">
              <span>Est. LTV</span>
              <strong>{project.economics.estimatedLtv}</strong>
            </div>
            <div className="metric">
              <span>Gross Margin</span>
              <strong>{project.economics.grossMarginAssumption}</strong>
            </div>
          </div>
          <div>
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase" }}>Pricing</strong>
            <ul style={{ margin: "4px 0 0 0", paddingLeft: "18px", fontSize: "13px" }}>
              {project.economics.pricingHypotheses.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Risks */}
      <section className="panel" style={{ gridColumn: "1 / -1" }}>
        <header className="panel-header">
          <h2><ShieldAlert size={16} /> Risks</h2>
          <span>{project.risks.length} active risks</span>
        </header>
        <div className="card-list" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: "12px" }}>
          {project.risks.map((risk) => (
            <article className="data-card" key={risk.id}>
              <div className="row-between">
                <strong>{risk.title}</strong>
                <span className={`status status-${risk.severity === "critical" || risk.severity === "high" ? "weak" : "unknown"}`}>
                  {risk.category}
                </span>
              </div>
              <p style={{ fontSize: "13px", margin: "6px 0" }}>{risk.mitigation}</p>
              <div style={{ fontSize: "12px", color: "var(--muted)", display: "flex", justifyContent: "space-between" }}>
                <span>Severity: {risk.severity}</span>
                <span>Status: {risk.status}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}

import { ShieldAlert, TrendingUp, Users, DollarSign, Building2 } from "lucide-react";
import type { BusinessProject } from "../../domain/project";

interface ResearchViewProps {
  project: BusinessProject;
}

export function ResearchView({ project }: ResearchViewProps) {
  return (
    <div className="research-grid">
      {/* Market Intelligence */}
      <section className="panel">
        <header className="panel-header">
          <h2><TrendingUp size={16} /> Market Intelligence</h2>
          <span>Segment score: {project.market.segmentAttractiveness}/100</span>
        </header>
        <div style={{ padding: "8px 0" }}>
          <p style={{ fontSize: "14px", lineHeight: 1.5, margin: "0 0 16px 0" }}>{project.market.description}</p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "16px" }}>
            <div className="metric">
              <span>Maturity</span>
              <strong style={{ textTransform: "capitalize" }}>{project.market.maturity}</strong>
            </div>
            <div className="metric">
              <span>Trend Direction</span>
              <strong style={{ textTransform: "capitalize" }}>{project.market.trendDirection}</strong>
            </div>
          </div>
          <div style={{ marginBottom: "12px" }}>
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
              Key Signals
            </strong>
            <ul style={{ margin: "6px 0 0 0", paddingLeft: "18px", fontSize: "13px" }}>
              {project.market.signals.map((signal) => (
                <li key={signal}>{signal}</li>
              ))}
            </ul>
          </div>
          {project.market.unresolvedQuestions.length > 0 && (
            <div style={{ background: "var(--surface)", padding: "12px", borderRadius: "6px", border: "1px solid var(--line)" }}>
              <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase" }}>Unresolved Questions</strong>
              <ul style={{ margin: "6px 0 0 0", paddingLeft: "18px", fontSize: "13px" }}>
                {project.market.unresolvedQuestions.map((q) => (
                  <li key={q}>{q}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Customer Intelligence */}
      <section className="panel">
        <header className="panel-header">
          <h2><Users size={16} /> Customer & ICP</h2>
          <span className={`status status-${project.customer.urgency === "high" ? "strong" : "promising"}`}>
            {project.customer.urgency} urgency
          </span>
        </header>
        <div style={{ padding: "8px 0" }}>
          <div style={{ marginBottom: "14px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>ICP Profile</span>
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
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase" }}>Core Pains</strong>
            <ul style={{ margin: "4px 0 0 0", paddingLeft: "18px", fontSize: "13px" }}>
              {project.customer.pains.map((pain) => (
                <li key={pain}>{pain}</li>
              ))}
            </ul>
          </div>
          <div style={{ marginBottom: "12px" }}>
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase" }}>Willingness to Pay</strong>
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
              No competitor profiles added yet. Run mock research to generate synthetic market landscape data.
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
          <h2><DollarSign size={16} /> Unit Economics & Pricing</h2>
          <span>Model Assumptions</span>
        </header>
        <div style={{ padding: "8px 0" }}>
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
            <strong style={{ fontSize: "12px", color: "var(--muted)", textTransform: "uppercase" }}>Pricing Hypotheses</strong>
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
          <h2><ShieldAlert size={16} /> Key Risks</h2>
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

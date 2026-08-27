import { Beaker, ShieldAlert } from "lucide-react";
import type { BusinessProject } from "../../domain/project";

interface DiagnosisViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onLaunchMarketingExperiment: (projectId: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function DiagnosisView({ project, isWorking, onLaunchMarketingExperiment, onNotice }: DiagnosisViewProps) {
  // Derive synthetic diagnostic conclusions based on metrics & evidence
  const hasWeakMetrics = project.metrics.some((m) => m.state === "weak");
  const diagnosisOutput = hasWeakMetrics
    ? {
        rootCause: "Weak Urgency & ICP Misalignment",
        explanation: "Visitors land on page but signup conversion drops because the value proposition does not address immediate operational pain.",
        recommendation: "Launch a new marketing iteration targeting CFOs rather than mid-level controllers.",
      }
    : {
        rootCause: "Insufficient Validation Volume",
        explanation: "Metrics are early or synthetic fixtures. Additional evidence from outreach or landing page tests is needed.",
        recommendation: "Run a demand validation batch or test a new headline variant.",
      };

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* Performance Metrics Dashboard */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px" }}>
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>Post-Launch Funnel Metrics</h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>Performance Telemetry</span>
        </header>
        <div className="summary-grid compact" style={{ padding: "0 24px 20px 24px", gap: "12px" }}>
          {project.metrics.length === 0 && (
            <p className="empty-inline">No launch metrics recorded yet. Add metrics to diagnose activation, conversion, CAC, and retention.</p>
          )}
          {project.metrics.map((metric) => (
            <div className="metric" key={metric.label} style={{ padding: "12px 14px", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "10px" }}>
              <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>{metric.label}</span>
              <strong style={{ fontSize: "16px", fontWeight: 800, marginTop: "2px", color: metric.state === "weak" ? "var(--bad, #ef4444)" : "var(--ink)" }}>
                {metric.value}
              </strong>
            </div>
          ))}
        </div>
      </section>

      {/* Diagnostic Engine Conclusion */}
      <section className="panel" style={{ borderRadius: "14px", border: "1px solid var(--accent-soft)" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700, display: "inline-flex", alignItems: "center", gap: "8px" }}>
            <ShieldAlert size={18} color="var(--accent)" /> Evidence-Linked Diagnosis Engine
          </h2>
          <span className="status status-promising" style={{ fontSize: "11px" }}>Automated Diagnostic Output</span>
        </header>
        <div style={{ padding: "0 24px 24px 24px" }}>
          <strong style={{ fontSize: "16px", display: "block", marginBottom: "6px", color: "var(--ink)", fontWeight: 800 }}>{diagnosisOutput.rootCause}</strong>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 16px 0", lineHeight: 1.5 }}>
            {diagnosisOutput.explanation}
          </p>
          <div style={{ background: "var(--surface-subtle)", padding: "14px 18px", borderRadius: "10px", border: "1px solid var(--line)" }}>
            <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "4px" }}>
              Recommended Next Action
            </span>
            <strong style={{ fontSize: "14px", color: "var(--ink)", fontWeight: 700 }}>{diagnosisOutput.recommendation}</strong>
          </div>
        </div>
      </section>

      {/* Marketing Iterations Workflow */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px" }}>
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>Marketing Positioning Iterations</h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.marketingIterations.length} iterations</span>
        </header>
        <div className="card-list" style={{ padding: "0 24px 20px 24px", gap: "12px" }}>
          {project.marketingIterations.length === 0 && (
            <p className="empty-inline">No positioning iterations recorded yet. Launch a validation experiment to test new positioning.</p>
          )}
          {project.marketingIterations.map((iteration) => (
            <article className="data-card" key={iteration.id} style={{ padding: "16px", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "10px" }}>
              <div style={{ marginBottom: "8px" }}>
                <span className="chip" style={{ fontSize: "10px", marginBottom: "6px" }}>PREVIOUS: {iteration.previousMessage}</span>
                <h3 style={{ fontSize: "15px", margin: "6px 0 4px 0", fontWeight: 700 }}>{iteration.headline}</h3>
              </div>
              <p style={{ fontSize: "13px", margin: "0 0 10px 0", color: "var(--muted)" }}><strong>Value Prop:</strong> {iteration.valueProposition}</p>
              <div style={{ fontSize: "12px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", color: "var(--muted)", padding: "10px", background: "var(--surface-subtle)", borderRadius: "8px" }}>
                <span>Channel: <strong>{iteration.channel}</strong></span>
                <span>Expected: <strong>{iteration.expectedEffect}</strong></span>
              </div>
              <p style={{ fontSize: "12px", color: "var(--good, #10b981)", margin: "10px 0 0 0", fontWeight: 600 }}>
                Conclusion: {iteration.conclusion}
              </p>
            </article>
          ))}
        </div>
        <div style={{ padding: "0 24px 20px 24px" }}>
          <button
            type="button"
            className="primary-action"
            disabled={isWorking}
            style={{ fontSize: "12px", gap: "6px" }}
            onClick={() =>
              void onLaunchMarketingExperiment(project.id).then(() =>
                onNotice("New mock validation experiment launched.")
              )
            }
          >
            <Beaker size={14} /> Launch Validation Experiment
          </button>
        </div>
      </section>
    </div>
  );
}

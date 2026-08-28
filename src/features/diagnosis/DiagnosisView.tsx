import { Beaker, Plus, ShieldAlert } from "lucide-react";
import { useState } from "react";
import type { BusinessProject } from "../../domain/project";
import { Modal } from "../../components/ui/Modal";

interface DiagnosisViewProps {
  project: BusinessProject;
  isWorking: boolean;
  onLaunchMarketingExperiment: (projectId: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function DiagnosisView({ project, isWorking, onLaunchMarketingExperiment, onNotice }: DiagnosisViewProps) {
  const [isRecordMetricOpen, setIsRecordMetricOpen] = useState(false);
  const [metricLabel, setMetricLabel] = useState("");
  const [metricValue, setMetricValue] = useState("");
  const [customMetrics, setCustomMetrics] = useState<Array<{ label: string; value: string; state: "normal" | "weak" }>>([]);

  const allMetrics = [...project.metrics, ...customMetrics];

  // Derive synthetic diagnostic conclusions based on metrics & evidence
  const hasWeakMetrics = allMetrics.some((m) => m.state === "weak");
  const diagnosisOutput = hasWeakMetrics
    ? {
        rootCause: "Weak urgency and ICP fit",
        explanation: "Visitors arrive, but the offer does not address immediate operational pain.",
        recommendation: "Test positioning for CFOs instead of mid-level controllers.",
      }
    : {
        rootCause: "Not enough validation volume",
        explanation: "Metrics are early or synthetic. More demand evidence is needed.",
        recommendation: "Run outreach or test a new headline.",
      };

  function handleRecordMetricSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!metricLabel.trim() || !metricValue.trim()) return;
    setCustomMetrics((prev) => [
      ...prev,
      { label: metricLabel.trim(), value: metricValue.trim(), state: metricValue.includes("%") && parseFloat(metricValue) < 3 ? "weak" : "normal" },
    ]);
    setMetricLabel("");
    setMetricValue("");
    setIsRecordMetricOpen(false);
    onNotice(`Recorded performance metric: ${metricLabel}.`);
  }

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {/* Performance Metrics Dashboard */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>Funnel metrics</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>Performance</span>
          </div>
          <button
            type="button"
            className="primary-action"
            style={{ fontSize: "12px", padding: "6px 12px", gap: "4px" }}
            onClick={() => setIsRecordMetricOpen(true)}
          >
            <Plus size={14} /> Record Metric
          </button>
        </header>
        <div className="summary-grid compact" style={{ padding: "0 24px 20px 24px", gap: "12px" }}>
          {allMetrics.length === 0 && (
            <p className="empty-inline">No metrics yet. Add conversion, CAC, or retention.</p>
          )}
          {allMetrics.map((metric) => (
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
            <ShieldAlert size={18} color="var(--accent)" /> Diagnosis
          </h2>
          <span className="status status-promising" style={{ fontSize: "11px" }}>MOCK</span>
        </header>
        <div style={{ padding: "0 24px 24px 24px" }}>
          <strong style={{ fontSize: "16px", display: "block", marginBottom: "6px", color: "var(--ink)", fontWeight: 800 }}>{diagnosisOutput.rootCause}</strong>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 16px 0", lineHeight: 1.5 }}>
            {diagnosisOutput.explanation}
          </p>
          <div style={{ background: "var(--surface-subtle)", padding: "14px 18px", borderRadius: "10px", border: "1px solid var(--line)" }}>
            <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "4px" }}>
              Next step
            </span>
            <strong style={{ fontSize: "14px", color: "var(--ink)", fontWeight: 700 }}>{diagnosisOutput.recommendation}</strong>
          </div>
        </div>
      </section>

      {/* Marketing Iterations Workflow */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px" }}>
          <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>Positioning tests</h2>
          <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.marketingIterations.length} iterations</span>
        </header>
        <div className="card-list" style={{ padding: "0 24px 20px 24px", gap: "12px" }}>
          {project.marketingIterations.length === 0 && (
            <p className="empty-inline">No positioning tests yet.</p>
          )}
          {project.marketingIterations.map((iteration) => (
            <article className="data-card" key={iteration.id} style={{ padding: "16px", background: "var(--surface)", border: "1px solid var(--line)", borderRadius: "10px" }}>
              <div style={{ marginBottom: "8px" }}>
                <span className="chip" style={{ fontSize: "10px", marginBottom: "6px" }}>PREVIOUS: {iteration.previousMessage}</span>
                <h3 style={{ fontSize: "15px", margin: "6px 0 4px 0", fontWeight: 700 }}>{iteration.headline}</h3>
              </div>
              <p style={{ fontSize: "13px", margin: "0 0 10px 0", color: "var(--muted)" }}><strong>Value:</strong> {iteration.valueProposition}</p>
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
            <Beaker size={14} /> Launch test
          </button>
        </div>
      </section>

      {/* Record Metric Modal */}
      {isRecordMetricOpen && (
        <Modal
          isOpen={isRecordMetricOpen}
          title="Record metric"
          subtitle="Add conversion, retention, CAC, or activation."
          onClose={() => setIsRecordMetricOpen(false)}
        >
          <form onSubmit={handleRecordMetricSubmit} className="form-grid">
            <label>
              <span>Metric</span>
              <input
                required
                value={metricLabel}
                onChange={(e) => setMetricLabel(e.target.value)}
                placeholder="e.g. 7-Day Activation Rate or CAC"
              />
            </label>
            <label>
              <span>Value</span>
              <input
                required
                value={metricValue}
                onChange={(e) => setMetricValue(e.target.value)}
                placeholder="e.g. 14.5% or $120"
              />
            </label>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <button type="button" onClick={() => setIsRecordMetricOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="primary-action">
                Save metric
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

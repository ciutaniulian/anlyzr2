import { AlertTriangle, Beaker, Plus, RefreshCw, ShieldAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import { DataProvenanceBadge } from "../../components/ui/ProvenanceBadge";
import { buildEightDimensionCertaintyBaseline } from "../../domain/certainty";
import { resolveAudienceLabel } from "../../domain/audience";
import type { BusinessMetric, BusinessProject } from "../../domain/project";
import { getValidationStrategy } from "../../domain/validationStrategy";
import type { CreateMarketingIterationPayload } from "../../services/contracts";
import { ensureInitialSwotEntries } from "../../services/swotService";
import { Modal } from "../../components/ui/Modal";
import { Button } from "../../components/ui/Button";
import { DropdownSelect } from "../../components/ui/DropdownSelect";
import {
  getProjectPipelineStatus,
  setPipelineSectionStatus,
} from "../workspace/initialAnalysisPipeline";
import { SwotSection } from "./SwotSection";

interface DiagnosisViewProps {
  canEdit?: boolean;
  project: BusinessProject;
  isWorking: boolean;
  onLaunchMarketingExperiment: (projectId: string, payload?: CreateMarketingIterationPayload) => Promise<BusinessProject>;
  onRecordMetric?: (projectId: string, metric: BusinessMetric) => Promise<BusinessProject>;
  onDeleteMetric?: (projectId: string, metricLabel: string) => Promise<BusinessProject>;
  onNotice: (message: string) => void;
}

export function DiagnosisView({
  canEdit = true,
  project,
  isWorking,
  onLaunchMarketingExperiment,
  onRecordMetric,
  onDeleteMetric,
  onNotice,
}: DiagnosisViewProps) {
  const [isRecordMetricOpen, setIsRecordMetricOpen] = useState(false);
  const [metricLabel, setMetricLabel] = useState("");
  const [metricValue, setMetricValue] = useState("");
  const [metricState, setMetricState] = useState<"healthy" | "weak" | "unknown">("healthy");

  const defaultPreviousMessage =
    project.marketingIterations[project.marketingIterations.length - 1]?.headline ||
    project.originalIdea ||
    "";

  // Positioning Iteration Modal State
  const [isPositioningModalOpen, setIsPositioningModalOpen] = useState(false);
  const [posHeadline, setPosHeadline] = useState("");
  const [posHypothesis, setPosHypothesis] = useState("");
  const [posValueProp, setPosValueProp] = useState("");
  const [posPrevious, setPosPrevious] = useState(defaultPreviousMessage);
  const [posChannel, setPosChannel] = useState("Outbound Email & Direct Demo");
  const [posExpected, setPosExpected] = useState("Increase reply rate by 2x");
  const [posCta, setPosCta] = useState("Request pilot");

  const allMetrics = project.metrics;
  const targetCustomerText = resolveAudienceLabel(project);
  const strategyProfile = getValidationStrategy(project.validationRoute.category);
  const recommendationText = strategyProfile.diagnosisRecommendation(targetCustomerText);

  const hasWeakMetrics = allMetrics.some((m) => m.state === "weak");
  const diagnosisOutput = hasWeakMetrics
    ? {
        rootCause: "Weak conversion & audience alignment",
        explanation: `Visitors arrive, but current performance indicates the offer does not strongly convert ${targetCustomerText}.`,
        recommendation: recommendationText,
      }
    : {
        rootCause: "Not enough validation volume",
        explanation: "Metrics are early or synthetic. More demand evidence is needed.",
        recommendation: `Run outreach or test a new headline aimed at ${targetCustomerText}.`,
      };

  async function handleRecordMetricSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    if (!metricLabel.trim() || !metricValue.trim()) return;

    const newMetric: BusinessMetric = {
      label: metricLabel.trim(),
      value: metricValue.trim(),
      state: metricState,
    };
    if (onRecordMetric) {
      await onRecordMetric(project.id, newMetric);
    }
    setMetricLabel("");
    setMetricValue("");
    setMetricState("healthy");
    setIsRecordMetricOpen(false);
    onNotice(`Recorded performance metric: ${newMetric.label}.`);
  }

  async function handleLaunchPositioningSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    if (!posHeadline.trim()) return;

    const resolvedHypothesis =
      posHypothesis.trim() ||
      `${targetCustomerText} will respond with stronger urgency to "${posHeadline.trim()}" than the baseline message.`;
    const resolvedPrevious = posPrevious.trim() || defaultPreviousMessage || undefined;

    await onLaunchMarketingExperiment(project.id, {
      headline: posHeadline.trim(),
      newHypothesis: resolvedHypothesis,
      valueProposition: posValueProp.trim() || undefined,
      previousMessage: resolvedPrevious,
      channel: posChannel.trim() || undefined,
      expectedEffect: posExpected.trim() || undefined,
      cta: posCta.trim() || undefined,
    });

    setIsPositioningModalOpen(false);
    setPosHeadline("");
    setPosHypothesis("");
    setPosValueProp("");
    setPosPrevious(defaultPreviousMessage);
    onNotice("Positioning iteration and draft experiment created. Set measurement thresholds before running the test.");
  }

  const pipelineStatus = getProjectPipelineStatus(project.id);
  const [diagnosisPendingRetry, setDiagnosisPendingRetry] = useState(
    pipelineStatus?.diagnosis === "pending_retry"
  );
  const [retryingDiagnosis, setRetryingDiagnosis] = useState(false);
  const [swotSeedNonce, setSwotSeedNonce] = useState(0);
  const eightDimensionBaseline = buildEightDimensionCertaintyBaseline(project);

  async function handleRetryDiagnosis() {
    if (retryingDiagnosis) return;
    setRetryingDiagnosis(true);
    try {
      buildEightDimensionCertaintyBaseline(project);
      await ensureInitialSwotEntries(project);
      setPipelineSectionStatus(project.id, "diagnosis", "completed");
      setDiagnosisPendingRetry(false);
      setSwotSeedNonce((n) => n + 1);
      onNotice("Diagnosis certainty baseline and SWOT profile synthesized.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not synthesize initial diagnosis.";
      setPipelineSectionStatus(project.id, "diagnosis", "pending_retry", msg);
      setDiagnosisPendingRetry(true);
      onNotice(msg);
    } finally {
      setRetryingDiagnosis(false);
    }
  }

  return (
    <div className="workspace-stack" style={{ gap: "20px" }}>
      {diagnosisPendingRetry && (
        <section
          className="panel"
          role="status"
          style={{
            padding: "12px 16px",
            border: "1px solid var(--warn)",
            borderRadius: "12px",
            background: "var(--warn-soft)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
            flexWrap: "wrap",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", color: "var(--ink)" }}>
            <AlertTriangle size={15} color="var(--warn)" />
            <span>
              <strong>Pending retry:</strong>{" "}
              {pipelineStatus?.errors.diagnosis || "Initial strategic diagnosis synthesis did not finish."}
            </span>
          </span>
          <Button
            variant="secondary"
            icon={<RefreshCw size={13} className={retryingDiagnosis ? "spin-slow" : ""} />}
            disabled={retryingDiagnosis}
            onClick={() => void handleRetryDiagnosis()}
          >
            {retryingDiagnosis ? "Retrying..." : "Retry synthesis"}
          </Button>
        </section>
      )}

      {/* 8-Dimension Certainty Baseline */}
      <section className="panel" aria-label="8-Dimension Certainty Baseline" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "10px" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>8-Dimension Certainty Baseline</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>
              Automatically initialized from discovery evidence. Desk Research stays capped at 70% until Real Observed behavior is recorded.
            </span>
          </div>
          <span className="chip tabular" style={{ fontSize: "11px" }}>8 dimensions tracked</span>
        </header>
        <div
          style={{
            padding: "0 24px 20px 24px",
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))",
            gap: "12px",
          }}
        >
          {eightDimensionBaseline.map((dim) => (
            <div
              key={dim.key}
              style={{
                padding: "12px 14px",
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "10px",
                display: "flex",
                flexDirection: "column",
                gap: "8px",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                <strong style={{ fontSize: "13px", color: "var(--ink)" }}>{dim.label}</strong>
                <strong className="tabular" style={{ fontSize: "14px", color: dim.score > 70 ? "var(--good)" : "var(--accent)" }}>
                  {dim.score}%
                </strong>
              </div>
              <div
                style={{
                  width: "100%",
                  height: "6px",
                  borderRadius: "999px",
                  background: "var(--surface-strong, rgba(0,0,0,0.08))",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    width: "100%",
                    height: "100%",
                    transformOrigin: "left",
                    transform: `scaleX(${Math.max(0, Math.min(1, dim.score / 100))})`,
                    background: dim.provenance === "real_observed" ? "var(--good, #34c759)" : "var(--accent, #0071e3)",
                    transition: "transform 0.2s ease",
                  }}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                <DataProvenanceBadge
                  evidence={{
                    status: dim.provenance === "real_observed" ? "verified" : "synthetic",
                    provenance: dim.provenance,
                  }}
                />
                <span className="tabular" style={{ fontSize: "11px", color: "var(--muted)" }}>
                  {dim.evidenceCount} {dim.evidenceCount === 1 ? "signal" : "signals"}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <SwotSection key={`${project.id}-${swotSeedNonce}`} project={project} canEdit={canEdit} autoSeedBaseline />
      {/* Performance Metrics Dashboard */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>Telemetry & Funnel Metrics</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{allMetrics.length} metrics tracked</span>
          </div>
          <Button
            variant="primary"
            icon={<Plus size={14} />}
            style={{ fontSize: "12px", padding: "6px 12px" }}
            onClick={() => setIsRecordMetricOpen(true)}
            disabled={!canEdit || isWorking}
          >
            Record Metric
          </Button>
        </header>

        <div className="summary-grid compact" style={{ padding: "0 24px 20px 24px", gap: "12px" }}>
          {allMetrics.length === 0 && (
            <p className="empty-inline">No metrics recorded yet. Add conversion, CAC, WTP, or activation metrics.</p>
          )}
          {allMetrics.map((metric) => (
            <div
              className="metric"
              key={metric.label}
              style={{
                padding: "12px 14px",
                background: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: "10px",
                position: "relative",
                display: "flex",
                flexDirection: "column",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                  {metric.label}
                </span>
                {canEdit && onDeleteMetric && (
                  <Button
                    variant="ghost"
                    icon={<Trash2 size={12} />}
                    onClick={() =>
                      void onDeleteMetric(project.id, metric.label)
                        .then(() => onNotice(`Deleted metric: ${metric.label}`))
                        .catch((error: unknown) =>
                          onNotice(error instanceof Error ? error.message : "Could not delete metric.")
                        )
                    }
                    title="Delete metric"
                    style={{ padding: "2px", minHeight: "auto" }}
                  />
                )}
              </div>
              <strong
                style={{
                  fontSize: "18px",
                  fontWeight: 800,
                  marginTop: "6px",
                  color: metric.state === "weak" ? "var(--bad)" : "var(--ink)",
                }}
              >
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
            <ShieldAlert size={18} color="var(--accent)" /> Automated Diagnosis
          </h2>
          <span className="status status-promising" style={{ fontSize: "11px" }}>ANALYSIS</span>
        </header>
        <div style={{ padding: "0 24px 24px 24px" }}>
          <strong style={{ fontSize: "16px", display: "block", marginBottom: "6px", color: "var(--ink)", fontWeight: 800 }}>
            {diagnosisOutput.rootCause}
          </strong>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: "0 0 16px 0", lineHeight: 1.5 }}>
            {diagnosisOutput.explanation}
          </p>
          <div style={{ background: "var(--surface-subtle)", padding: "14px 18px", borderRadius: "10px", border: "1px solid var(--line)" }}>
            <span style={{ fontSize: "11px", color: "var(--muted)", textTransform: "uppercase", letterSpacing: "0.5px", display: "block", marginBottom: "4px" }}>
              Recommended next step
            </span>
            <strong style={{ fontSize: "14px", color: "var(--ink)", fontWeight: 700 }}>
              {diagnosisOutput.recommendation}
            </strong>
          </div>
        </div>
      </section>

      {/* Marketing Iterations Workflow */}
      <section className="panel" style={{ borderRadius: "14px" }}>
        <header className="panel-header" style={{ padding: "18px 24px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div>
            <h2 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>Positioning Iterations</h2>
            <span style={{ fontSize: "12px", color: "var(--muted)" }}>{project.marketingIterations.length} tests</span>
          </div>
          <Button
            variant="primary"
            disabled={isWorking || !canEdit}
            icon={<Plus size={14} />}
            style={{ fontSize: "12px", padding: "6px 12px" }}
            onClick={() => {
              setPosPrevious((prev) => prev || defaultPreviousMessage);
              setIsPositioningModalOpen(true);
            }}
          >
            New Positioning Test
          </Button>
        </header>

        <div className="card-list" style={{ padding: "0 24px 20px 24px", gap: "12px" }}>
          {project.marketingIterations.length === 0 && (
            <p className="empty-inline">No positioning tests created yet. Test distinct narrative angles and headlines.</p>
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
              <p style={{ fontSize: "12px", color: "var(--good)", margin: "10px 0 0 0", fontWeight: 600 }}>
                Conclusion: {iteration.conclusion}
              </p>
            </article>
          ))}
        </div>
      </section>

      {/* Record Metric Modal */}
      {canEdit && isRecordMetricOpen && (
        <Modal
          isOpen={isRecordMetricOpen}
          title="Record metric"
          subtitle="Add conversion, retention, CAC, or activation."
          onClose={() => setIsRecordMetricOpen(false)}
        >
          <form onSubmit={handleRecordMetricSubmit} className="form-grid">
            <label>
              <span>Metric Label</span>
              <input
                required
                value={metricLabel}
                onChange={(e) => setMetricLabel(e.target.value)}
                placeholder="e.g. Waitlist Conversion Rate"
              />
            </label>
            <label>
              <span>Metric Value</span>
              <input
                required
                value={metricValue}
                onChange={(e) => setMetricValue(e.target.value)}
                placeholder="e.g. 9.5% or $450"
              />
            </label>
            <div>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--muted)", display: "block", marginBottom: "6px" }}>
                Metric Health State
              </span>
              <DropdownSelect
                value={metricState}
                onChange={(val) => setMetricState(val as "healthy" | "weak" | "unknown")}
                variant="default"
                options={[
                  { value: "healthy", label: "Healthy", badge: "PASS", badgeColor: "#34c759", description: "Above target threshold" },
                  { value: "weak", label: "Weak", badge: "ALERT", badgeColor: "#ff3b30", description: "Behind target / problematic" },
                  { value: "unknown", label: "Unknown", badge: "EARLY", badgeColor: "#8e8e93", description: "Early telemetry / accumulating data" },
                ]}
                ariaLabel="Metric Health State"
              />
            </div>
            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "10px" }}>
              <Button type="button" variant="secondary" onClick={() => setIsRecordMetricOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save metric
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Positioning Iteration Modal */}
      {canEdit && isPositioningModalOpen && (
        <Modal
          isOpen={isPositioningModalOpen}
          title="Create positioning iteration"
          subtitle="Define a narrative and a draft experiment. Set measurement thresholds before running the test."
          onClose={() => setIsPositioningModalOpen(false)}
          maxWidth="640px"
        >
          <form onSubmit={handleLaunchPositioningSubmit} className="form-grid">
            <label>
              <span>New Headline</span>
              <input
                required
                value={posHeadline}
                onChange={(e) => setPosHeadline(e.target.value)}
                placeholder="e.g. Know which invoices are missing before month-end close"
              />
            </label>

            <label>
              <span>New Positioning Hypothesis <small style={{ fontWeight: 400, color: "var(--muted)" }}>(optional — auto-filled if blank)</small></span>
              <textarea
                rows={2}
                value={posHypothesis}
                onChange={(e) => setPosHypothesis(e.target.value)}
                placeholder="e.g. Controllers respond better to close-time risk language than automation language."
              />
            </label>

            <details
              style={{
                border: "1px solid var(--line)",
                borderRadius: "10px",
                padding: "10px 12px",
                background: "var(--surface-subtle, rgba(0,0,0,0.02))",
              }}
            >
              <summary style={{ cursor: "pointer", fontSize: "12.5px", fontWeight: 600, color: "var(--accent)" }}>
                Additional positioning details (optional)
              </summary>
              <div className="form-grid" style={{ marginTop: "10px" }}>
                <label>
                  <span>Value Proposition</span>
                  <textarea
                    rows={2}
                    value={posValueProp}
                    onChange={(e) => setPosValueProp(e.target.value)}
                    placeholder="e.g. Eliminates missing invoice delays before project books close."
                  />
                </label>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <label>
                    <span>Previous Message Baseline</span>
                    <input
                      value={posPrevious}
                      onChange={(e) => setPosPrevious(e.target.value)}
                      placeholder="e.g. Automated invoice reconciliation"
                    />
                  </label>

                  <label>
                    <span>Channel</span>
                    <input
                      value={posChannel}
                      onChange={(e) => setPosChannel(e.target.value)}
                      placeholder="e.g. Outbound email batch"
                    />
                  </label>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <label>
                    <span>Expected Effect</span>
                    <input
                      value={posExpected}
                      onChange={(e) => setPosExpected(e.target.value)}
                      placeholder="e.g. Increase reply rate from 8% to 15%"
                    />
                  </label>

                  <label>
                    <span>Call to Action</span>
                    <input
                      value={posCta}
                      onChange={(e) => setPosCta(e.target.value)}
                      placeholder="e.g. Request pilot"
                    />
                  </label>
                </div>
              </div>
            </details>

            <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
              <Button type="button" variant="secondary" onClick={() => setIsPositioningModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isWorking || !canEdit} icon={<Beaker size={14} />}>
                Create Positioning Draft
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}

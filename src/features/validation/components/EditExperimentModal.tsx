import { Edit3, Loader2, Save } from "lucide-react";
import { useState } from "react";
import type { Experiment } from "../../../domain/experiment";
import type { UpdateExperimentPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface EditExperimentModalProps {
  isOpen: boolean;
  experiment: Experiment;
  isWorking?: boolean;
  onClose: () => void;
  onSave: (updates: UpdateExperimentPayload) => Promise<void>;
  onNotice?: (msg: string) => void;
}

export function EditExperimentModal({
  isOpen,
  experiment,
  isWorking = false,
  onClose,
  onSave,
  onNotice,
}: EditExperimentModalProps) {
  const [hypothesis, setHypothesis] = useState(experiment.hypothesis);
  const [method, setMethod] = useState(experiment.method);
  const [audience, setAudience] = useState(experiment.audience);
  const [expectedOutcome, setExpectedOutcome] = useState(experiment.expectedOutcome);
  const [targetLabel, setTargetLabel] = useState(
    experiment.metrics?.[0]?.label ||
      (experiment as { targetMetricLabel?: string }).targetMetricLabel ||
      "Target Conversion Rate"
  );
  const [targetValue, setTargetValue] = useState(
    experiment.metrics?.[0]?.target ||
      (experiment as { targetMetricValue?: string }).targetMetricValue ||
      "10%"
  );
  const [successThreshold, setSuccessThreshold] = useState(experiment.decisionRule?.successThreshold ?? 3);
  const [failureThreshold, setFailureThreshold] = useState(experiment.decisionRule?.failureThreshold ?? 0);
  const [minimumSampleSize, setMinimumSampleSize] = useState(experiment.decisionRule?.minimumSampleSize ?? 10);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!hypothesis.trim() || !method.trim() || !audience.trim() || !expectedOutcome.trim() || successThreshold <= failureThreshold || minimumSampleSize < 1) return;

    await onSave({
      hypothesis: hypothesis.trim(),
      method: method.trim(),
      audience: audience.trim(),
      expectedOutcome: expectedOutcome.trim(),
      targetMetricLabel: targetLabel.trim() || undefined,
      targetMetricValue: targetValue.trim() || undefined,
      successThreshold,
      failureThreshold,
      minimumSampleSize,
      metricUnit: "count",
    });

    onNotice?.("Validation experiment updated.");
    onClose();
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Edit validation experiment"
      subtitle={`Configure test parameters for "${experiment.type.replaceAll("_", " ")}"`}
      onClose={onClose}
      maxWidth="640px"
      headerAction={
        <div
          style={{
            background: "var(--accent-soft)",
            color: "var(--accent)",
            padding: "6px",
            borderRadius: "8px",
            display: "flex",
          }}
        >
          <Edit3 size={16} />
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="form-grid">
        <label>
          <span>Hypothesis Statement</span>
          <textarea
            required
            rows={2}
            value={hypothesis}
            onChange={(e) => setHypothesis(e.target.value)}
            placeholder="e.g. Target buyers will schedule a demo when offered 2-day invoice cycle time"
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <label>
            <span>Target Audience</span>
            <input
              required
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              placeholder="e.g. Construction financial controllers"
            />
          </label>

          <label>
            <span>Testing Method</span>
            <input
              required
              type="text"
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              placeholder="e.g. Cold email sequence (30 contacts)"
            />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
          <label><span>Success if at least</span><input type="number" min={1} required value={successThreshold} onChange={(event) => setSuccessThreshold(Number(event.target.value))} /></label>
          <label><span>Failure if at most</span><input type="number" min={0} required value={failureThreshold} onChange={(event) => setFailureThreshold(Number(event.target.value))} /></label>
          <label><span>Minimum buyers</span><input type="number" min={1} required value={minimumSampleSize} onChange={(event) => setMinimumSampleSize(Number(event.target.value))} /></label>
        </div>

        <label>
          <span>Expected Outcome / Success Signal</span>
          <input
            required
            type="text"
            value={expectedOutcome}
            onChange={(e) => setExpectedOutcome(e.target.value)}
            placeholder="e.g. 5 discovery interviews booked out of 30 sends"
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <label>
            <span>Target Metric Label</span>
            <input
              type="text"
              value={targetLabel}
              onChange={(e) => setTargetLabel(e.target.value)}
              placeholder="e.g. Reply Rate"
            />
          </label>

          <label>
            <span>Target Goal Value</span>
            <input
              type="text"
              value={targetValue}
              onChange={(e) => setTargetValue(e.target.value)}
              placeholder="e.g. 15%"
            />
          </label>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "14px" }}>
          <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
            Changes persist to active project state.
          </span>
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={isWorking}>
              Cancel
            </button>
            <button type="submit" className="primary-action" disabled={isWorking}>
              {isWorking ? (
                <>
                  <Loader2 className="spin" size={14} /> Saving...
                </>
              ) : (
                <>
                  <Save size={14} /> Save Changes
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

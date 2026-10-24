import { Beaker } from "lucide-react";
import { useState } from "react";
import type { BusinessHypothesis } from "../../../domain/project";
import type { ExperimentType } from "../../../domain/experiment";
import type { CreateExperimentPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface CreateExperimentModalProps {
  isOpen: boolean;
  hypotheses: BusinessHypothesis[];
  currentHypothesis: BusinessHypothesis;
  targetCustomer: string;
  isB2B: boolean;
  isWorking: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateExperimentPayload) => Promise<void>;
}

export function CreateExperimentModal({
  isOpen,
  hypotheses,
  currentHypothesis,
  targetCustomer,
  isB2B,
  isWorking,
  onClose,
  onSubmit,
}: CreateExperimentModalProps) {
  const [selectedHypothesisId, setSelectedHypothesisId] = useState(currentHypothesis.id);
  const [type, setType] = useState<ExperimentType>(isB2B ? "pilot" : "waitlist");
  const [hypothesisText, setHypothesisText] = useState(currentHypothesis.statement);
  const [method, setMethod] = useState(
    isB2B
      ? "Direct 15-minute pilot interest conversation with 10 targeted buyers."
      : "Share waitlist landing page in 2 target community channels."
  );
  const [audience, setAudience] = useState(targetCustomer);
  const [expectedOutcome, setExpectedOutcome] = useState(
    isB2B ? "3 positive pilot commitment responses out of 10 conversations." : "15% waitlist signup rate from 150 unique views."
  );
  const [targetMetricLabel, setTargetMetricLabel] = useState(isB2B ? "Pilot Commitments" : "Waitlist Signups");
  const [targetMetricValue, setTargetMetricValue] = useState(isB2B ? "3" : "15%");
  const [successThreshold, setSuccessThreshold] = useState(3);
  const [failureThreshold, setFailureThreshold] = useState(0);
  const [minimumSampleSize, setMinimumSampleSize] = useState(10);

  const availableHypotheses = hypotheses.length > 0 ? hypotheses : [currentHypothesis];

  const handleHypothesisSelect = (hypId: string) => {
    setSelectedHypothesisId(hypId);
    const found = hypotheses.find((h) => h.id === hypId);
    if (found) {
      setHypothesisText(found.statement);
    }
  };

  const applyPreset = (presetType: ExperimentType) => {
    setType(presetType);
    if (presetType === "pricing") {
      setMethod("Present 3 tiered pricing anchors during discovery calls or landing page survey.");
      setExpectedOutcome("2 out of 5 prospects accept the $299/mo tier without price objection.");
      setTargetMetricLabel("Target Pricing Acceptance");
      setTargetMetricValue("40%");
    } else if (presetType === "survey") {
      setMethod("Send a 3-question problem urgency survey to targeted buyers.");
      setExpectedOutcome("20 completed survey responses confirming high pain urgency.");
      setTargetMetricLabel("Survey Responses");
      setTargetMetricValue("20");
    } else if (presetType === "pilot") {
      setMethod("Propose a 14-day zero-risk pilot agreement during validation outreach.");
      setExpectedOutcome("3 signed or open pilot agreements.");
      setTargetMetricLabel("Pilot Requests");
      setTargetMetricValue("3");
    } else if (presetType === "community_post") {
      setMethod("Publish a structured feedback post in target online builder/user communities.");
      setExpectedOutcome("15 upvotes/replies providing qualitative problem validation.");
      setTargetMetricLabel("Community Replies");
      setTargetMetricValue("15");
    } else if (presetType === "ad") {
      setMethod("Run a $50 validation ad campaign testing 2 positioning hooks.");
      setExpectedOutcome("3.5% click-through rate to validation waitlist.");
      setTargetMetricLabel("Ad CTR");
      setTargetMetricValue("3.5%");
    } else if (presetType === "interview") {
      setMethod("Conduct 10 structured 15-minute customer problem interviews.");
      setExpectedOutcome("7 out of 10 interviewees confirm severe weekly pain.");
      setTargetMetricLabel("Completed Interviews");
      setTargetMetricValue("7");
    }
  };

  const experimentTypes: Array<{ type: ExperimentType; label: string }> = [
    { type: "pilot", label: "Pilot Request (B2B)" },
    { type: "pricing", label: "Pricing Test" },
    { type: "interview", label: "Problem Interview" },
    { type: "outreach", label: "Validation Outreach" },
    { type: "waitlist", label: "Waitlist Signup (B2C)" },
    { type: "community_post", label: "Community Post" },
    { type: "survey", label: "Urgency Survey" },
    { type: "ad", label: "Validation Ad Campaign" },
    { type: "preorder", label: "Pre-Order Deposit" },
  ];

  return (
    <Modal
      isOpen={isOpen}
      title="New experiment"
      subtitle="Test one hypothesis."
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSubmit({
            hypothesisId: selectedHypothesisId,
            type,
            hypothesis: hypothesisText.trim(),
            method: method.trim(),
            audience: audience.trim(),
            expectedOutcome: expectedOutcome.trim(),
            targetMetricLabel: targetMetricLabel.trim() || undefined,
            targetMetricValue: targetMetricValue.trim() || undefined,
            successThreshold,
            failureThreshold,
            minimumSampleSize,
            metricUnit: "count",
            status: "draft",
          });
        }}
        className="form-grid"
      >
        {/* Preset Selector Chips */}
        <div>
          <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, display: "block", marginBottom: "6px" }}>
            Experiment type
          </span>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
            {experimentTypes.map((item) => (
              <button
                key={item.type}
                type="button"
                className={type === item.type ? "chip is-active" : "chip"}
                onClick={() => applyPreset(item.type)}
                style={{ padding: "4px 10px", fontSize: "12px", cursor: "pointer" }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <label>
          <span>Hypothesis</span>
          <select
            value={selectedHypothesisId}
            onChange={(e) => handleHypothesisSelect(e.target.value)}
          >
            {availableHypotheses.map((h) => (
              <option key={h.id} value={h.id}>
                [{h.category.replaceAll("_", " ").toUpperCase()}] {h.statement}
              </option>
            ))}
          </select>
        </label>

        <label>
          <span>Statement</span>
          <input
            required
            value={hypothesisText}
            onChange={(e) => setHypothesisText(e.target.value)}
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <label>
            <span>Audience</span>
            <input
              required
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
            />
          </label>

          <label>
            <span>Method</span>
            <input
              required
              value={method}
              onChange={(e) => setMethod(e.target.value)}
            />
          </label>
        </div>

        <details
          style={{
            background: "var(--surface-subtle)",
            padding: "10px 14px",
            borderRadius: "10px",
            border: "1px solid var(--line)",
          }}
        >
          <summary
            style={{
              cursor: "pointer",
              fontSize: "12.5px",
              fontWeight: 600,
              color: "var(--ink)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
            }}
          >
            <span>Statistical thresholds &amp; target metrics (pre-configured)</span>
            <span style={{ fontSize: "11.5px", color: "var(--muted)", fontWeight: 500 }}>
              Success ≥{successThreshold} · Failure ≤{failureThreshold} · Min {minimumSampleSize} buyers
            </span>
          </summary>

          <div className="form-grid" style={{ marginTop: "12px" }}>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
              <label><span>Success if at least</span><input aria-label="Success threshold" type="number" min={1} required value={successThreshold} onChange={(event) => setSuccessThreshold(Number(event.target.value))} /></label>
              <label><span>Failure if at most</span><input aria-label="Failure threshold" type="number" min={0} required value={failureThreshold} onChange={(event) => setFailureThreshold(Number(event.target.value))} /></label>
              <label><span>After at least this many buyers</span><input aria-label="Minimum sample size" type="number" min={1} required value={minimumSampleSize} onChange={(event) => setMinimumSampleSize(Number(event.target.value))} /></label>
            </div>
            <small style={{ color: "var(--muted)" }}>Set both thresholds before the test starts. Results between them mean test more.</small>

            <label>
              <span>Expected outcome</span>
              <input
                required
                value={expectedOutcome}
                onChange={(e) => setExpectedOutcome(e.target.value)}
              />
            </label>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
              <label>
                <span>Metric</span>
                <input
                  value={targetMetricLabel}
                  onChange={(e) => setTargetMetricLabel(e.target.value)}
                  placeholder="e.g. Pilot Requests"
                />
              </label>

              <label>
                <span>Goal</span>
                <input
                  value={targetMetricValue}
                  onChange={(e) => setTargetMetricValue(e.target.value)}
                  placeholder="e.g. 3 or 15%"
                />
              </label>
            </div>
          </div>
        </details>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" onClick={onClose} disabled={isWorking}>
            Cancel
          </button>
          <button type="submit" className="primary-action" disabled={isWorking || successThreshold <= failureThreshold || minimumSampleSize < 1}>
            <Beaker size={14} style={{ marginRight: "4px" }} /> Save test
          </button>
        </div>
      </form>
    </Modal>
  );
}

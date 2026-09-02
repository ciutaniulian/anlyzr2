import { useState } from "react";
import type { BusinessProject, DecisionState } from "../../../domain/project";
import type { RecordDecisionPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";
import { Button } from "../../../components/ui/Button";
import { RotateCcw } from "lucide-react";

interface DecisionRecordModalProps {
  isOpen: boolean;
  project: BusinessProject;
  isWorking?: boolean;
  onClose: () => void;
  onSubmit: (payload: RecordDecisionPayload) => Promise<void>;
}

export function DecisionRecordModal({
  isOpen,
  project,
  isWorking = false,
  onClose,
  onSubmit,
}: DecisionRecordModalProps) {
  const recommendedDecision = project.recommendedDecision ?? project.decision;
  const provenance = project.decisionProvenance;

  const [decision, setDecision] = useState<DecisionState>(project.userDecision ?? recommendedDecision);
  const [reason, setReason] = useState(provenance?.verdictReason ?? "");
  const [strongestSupport, setStrongestSupport] = useState(provenance?.strongestSupport ?? "");
  const [strongestContradiction, setStrongestContradiction] = useState(provenance?.strongestContradiction ?? "");
  const [biggestUnknown, setBiggestUnknown] = useState(provenance?.biggestUnknown ?? "");
  const [nextAction, setNextAction] = useState(provenance?.nextRecommendedAction ?? "");

  const isOverrideActive = decision !== recommendedDecision;

  function handleResetToEngine() {
    setDecision(recommendedDecision);
    if (provenance?.verdictReason) {
      setReason(provenance.verdictReason);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!reason.trim()) return;

    await onSubmit({
      decision,
      reason: reason.trim(),
      strongestSupport: strongestSupport.trim() || undefined,
      strongestContradiction: strongestContradiction.trim() || undefined,
      biggestUnknown: biggestUnknown.trim() || undefined,
      nextRecommendedAction: nextAction.trim() || undefined,
    });
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Record validation decision"
      subtitle="Explicitly record your verdict and provenance. User decisions override engine calculations."
      onClose={onClose}
      maxWidth="640px"
    >
      <form onSubmit={handleSubmit} className="form-grid">
        {/* Recommended vs User Decision Banner */}
        <div
          style={{
            background: "var(--surface-subtle)",
            padding: "12px 16px",
            borderRadius: "10px",
            border: "1px solid var(--line)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "10px",
            fontSize: "12.5px",
          }}
        >
          <div>
            <span>
              System Recommended Verdict:{" "}
              <strong style={{ textTransform: "uppercase", color: "var(--accent)" }}>
                {recommendedDecision.replaceAll("_", " ")}
              </strong>
            </span>
            <span style={{ color: "var(--muted)", fontSize: "11.5px", marginLeft: "8px" }}>
              (Confidence: <strong>{project.confidence}%</strong>)
            </span>
          </div>

          {isOverrideActive && (
            <Button
              type="button"
              variant="ghost"
              icon={<RotateCcw size={12} />}
              style={{ fontSize: "11.5px", padding: "2px 8px" }}
              onClick={handleResetToEngine}
            >
              Reset to Engine Recommendation
            </Button>
          )}
        </div>

        <label>
          <span>Confirmed User Decision</span>
          <select value={decision} onChange={(e) => setDecision(e.target.value as DecisionState)}>
            <option value="research_more">RESEARCH MORE — Need initial customer problem proof</option>
            <option value="test_demand">TEST DEMAND — Early signals promising, test WTP & acquisition</option>
            <option value="build">BUILD — Verified demand & willingness to pay; proceed to MVP</option>
            <option value="pivot">PIVOT — Core assumptions contradicted; change segment or offer</option>
            <option value="pause">PAUSE — Missing critical inputs; hold experiment execution</option>
            <option value="stop">STOP — High contradiction density; archive or abandon concept</option>
          </select>
        </label>

        <label>
          <span>Decision Reason / Rationale</span>
          <textarea
            required
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Explain why you are making this decision based on logged evidence and experiment outcomes."
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <label>
            <span>Strongest Supporting Signal</span>
            <textarea
              rows={2}
              value={strongestSupport}
              onChange={(e) => setStrongestSupport(e.target.value)}
              placeholder="Verified evidence item or interview quote"
            />
          </label>

          <label>
            <span>Strongest Contradiction / Friction</span>
            <textarea
              rows={2}
              value={strongestContradiction}
              onChange={(e) => setStrongestContradiction(e.target.value)}
              placeholder="Key objection, pricing friction, or negative reply"
            />
          </label>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <label>
            <span>Biggest Remaining Unknown</span>
            <input
              value={biggestUnknown}
              onChange={(e) => setBiggestUnknown(e.target.value)}
              placeholder="Unresolved question before scaling"
            />
          </label>

          <label>
            <span>Next Action Required</span>
            <input
              value={nextAction}
              onChange={(e) => setNextAction(e.target.value)}
              placeholder="Immediate next operational experiment"
            />
          </label>
        </div>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "14px" }}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isWorking}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={isWorking || !reason.trim()}>
            {isWorking ? "Saving decision..." : "Confirm & Record Decision"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

import { useState } from "react";
import type { BusinessProject, DecisionState } from "../../../domain/project";
import type { RecordDecisionPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";
import { Button } from "../../../components/ui/Button";
import { DropdownSelect } from "../../../components/ui/DropdownSelect";
import { RotateCcw, ShieldCheck, GitFork, CheckCircle2, Lock } from "lucide-react";
import { decisionLabel } from "../projectCopy";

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

  const canBuild = recommendedDecision === "build";
  const [decision, setDecision] = useState<DecisionState>(project.userDecision === "build" && !canBuild ? "test_demand" : project.userDecision ?? recommendedDecision);
  const [reason, setReason] = useState(provenance?.verdictReason ?? "");
  const [strongestSupport, setStrongestSupport] = useState(provenance?.strongestSupport ?? "");
  const [strongestContradiction, setStrongestContradiction] = useState(provenance?.strongestContradiction ?? "");
  const [biggestUnknown, setBiggestUnknown] = useState(provenance?.biggestUnknown ?? "");
  const [nextAction, setNextAction] = useState(provenance?.nextRecommendedAction ?? "");

  const isOverrideActive = decision !== recommendedDecision;

  // Strategic leverage calculations
  const invalidatedAssumptionsCount = project.hypotheses?.filter(h => h.status === "contradicted" || h.status === "invalidated").length || 1;
  const sprintsPreserved = Math.max(1, Math.round((project.experiments?.length || 1) * 1.5 + (invalidatedAssumptionsCount * 0.5)));
  const capitalPreserved = `$${(sprintsPreserved * 15000).toLocaleString()}`;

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
      subtitle="Record your next step and why. A build decision requires a linked buyer-action result."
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
                {decisionLabel(recommendedDecision)}
              </strong>
            </span>
            <span style={{ color: "var(--muted)", fontSize: "11.5px", marginLeft: "8px" }}>
              (Confidence: <strong className="tabular">{project.confidence}%</strong>)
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
              Reset to System Recommendation
            </Button>
          )}
        </div>

        <div>
          <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--muted)", display: "block", marginBottom: "6px" }}>
            Confirmed User Decision
          </span>
          <DropdownSelect
            value={decision}
            onChange={(val) => setDecision(val as DecisionState)}
            variant="default"
            options={[
              { value: "research_more", label: "RESEARCH MORE", badge: "EXPLORE", badgeColor: "#0071e3", description: "Need initial customer problem proof" },
              { value: "test_demand", label: "TEST MORE", badge: "TEST", badgeColor: "#0071e3", description: "Run another small buyer test before building" },
              ...(canBuild ? [{ value: "build", label: "BUILD", badge: "CLEARED", badgeColor: "#34c759", description: "Linked buyer action passed the predeclared threshold" }] : []),
              { value: "pivot", label: "PIVOT", badge: "EVOLVE", badgeColor: "#5856d6", description: "Core assumption invalidated; evolve direction on a fresh branch" },
              { value: "pause", label: "PAUSE", badge: "HOLD", badgeColor: "#8e8e93", description: "Missing critical operational inputs; hold experiment execution" },
              { value: "stop", label: "STOP", badge: "SAVE RUNWAY", badgeColor: "#af52de", description: "Fatal flaw verified; preserve capital and engineering runway pre-code" },
            ]}
            ariaLabel="Confirmed User Decision"
          />

          {!canBuild && (
            <p style={{ fontSize: "12px", color: "var(--muted)", margin: "6px 0 0 0", lineHeight: 1.4 }}>
              <Lock size={12} style={{ display: "inline", verticalAlign: "text-bottom", marginRight: "4px" }} aria-hidden="true" />
              <strong>Build is locked to protect your runway.</strong> Run an outreach campaign or landing test that captures verified buyer action to unlock building.
            </p>
          )}
        </div>

        {/* Dynamic Delight Callouts: Milestone & Runway Framing */}
        {decision === "stop" && (
          <div
            className="press-spring"
            style={{
              padding: "12px 16px",
              borderRadius: "12px",
              border: "1px solid rgba(175, 82, 222, 0.35)",
              background: "linear-gradient(135deg, rgba(175, 82, 222, 0.08) 0%, rgba(0, 113, 227, 0.04) 100%)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 750,
                  letterSpacing: "0.5px",
                  textTransform: "uppercase",
                  padding: "2px 8px",
                  borderRadius: "980px",
                  background: "rgba(175, 82, 222, 0.15)",
                  color: "#af52de",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <ShieldCheck size={12} />
                Capital & Runway Protected
              </span>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>Strategic Founder Milestone</span>
            </div>
            <p style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", margin: "0 0 6px 0", lineHeight: 1.4 }}>
              Stopping now is a high-leverage victory.
            </p>
            <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "3px 8px",
                  borderRadius: "6px",
                  background: "rgba(175, 82, 222, 0.12)",
                  color: "#af52de",
                  fontWeight: 650,
                }}
              >
                {invalidatedAssumptionsCount} fatal assumption resolved pre-code
              </span>
              <span
                className="tabular"
                style={{
                  fontSize: "12px",
                  padding: "3px 8px",
                  borderRadius: "6px",
                  background: "rgba(0, 113, 227, 0.08)",
                  color: "var(--accent)",
                  fontWeight: 650,
                }}
              >
                ~{sprintsPreserved} engineering sprints preserved (~{capitalPreserved})
              </span>
            </div>
          </div>
        )}

        {decision === "pivot" && (
          <div
            className="press-spring"
            style={{
              padding: "12px 16px",
              borderRadius: "12px",
              border: "1px solid rgba(88, 86, 214, 0.35)",
              background: "linear-gradient(135deg, rgba(88, 86, 214, 0.08) 0%, rgba(52, 199, 89, 0.04) 100%)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 750,
                  letterSpacing: "0.5px",
                  textTransform: "uppercase",
                  padding: "2px 8px",
                  borderRadius: "980px",
                  background: "rgba(88, 86, 214, 0.15)",
                  color: "#5856d6",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <GitFork size={12} />
                Strategic Evolution
              </span>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>Learning Compounded</span>
            </div>
            <p style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", margin: "0 0 4px 0", lineHeight: 1.4 }}>
              Your invalidated assumption narrowed the true problem boundary.
            </p>
            <p style={{ fontSize: "12px", color: "var(--muted)", margin: 0, lineHeight: 1.4 }}>
              Forking to a branch preserves all verified evidence while testing a fresh offer, segment, or value proposition.
            </p>
          </div>
        )}

        {decision === "build" && (
          <div
            className="press-spring"
            style={{
              padding: "12px 16px",
              borderRadius: "12px",
              border: "1px solid rgba(52, 199, 89, 0.35)",
              background: "linear-gradient(135deg, rgba(52, 199, 89, 0.08) 0%, rgba(0, 113, 227, 0.04) 100%)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
              <span
                style={{
                  fontSize: "11px",
                  fontWeight: 750,
                  letterSpacing: "0.5px",
                  textTransform: "uppercase",
                  padding: "2px 8px",
                  borderRadius: "980px",
                  background: "rgba(52, 199, 89, 0.15)",
                  color: "#34c759",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <CheckCircle2 size={12} />
                Empirical Green Light
              </span>
              <span style={{ fontSize: "12px", color: "var(--muted)" }}>Validation Threshold Cleared</span>
            </div>
            <p style={{ fontSize: "13px", fontWeight: 600, color: "var(--ink)", margin: 0, lineHeight: 1.4 }}>
              Real buyer commitment verified. You have earned the right to write production code.
            </p>
          </div>
        )}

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

        <details
          style={{
            border: "1px solid var(--line)",
            borderRadius: "10px",
            padding: "10px 14px",
            background: "var(--surface-subtle)",
          }}
        >
          <summary
            style={{
              cursor: "pointer",
              fontSize: "12.5px",
              fontWeight: 600,
              color: "var(--ink)",
              userSelect: "none",
            }}
          >
            Review / edit audit provenance details (auto-populated)
          </summary>

          <div className="form-grid" style={{ marginTop: "12px" }}>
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
          </div>
        </details>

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

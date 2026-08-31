import { AlertCircle, Loader2, Save } from "lucide-react";
import { useState } from "react";
import type { OutreachMessage, Prospect } from "../../../domain/demand";
import type { SaveOutreachMessagePayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface OutreachMessageDrawerProps {
  isOpen: boolean;
  prospect: Prospect;
  message?: OutreachMessage;
  projectName: string;
  hypothesisStatement: string;
  isWorking?: boolean;
  onClose: () => void;
  onSave: (payload: SaveOutreachMessagePayload) => Promise<void>;
  onNotice?: (msg: string) => void;
}

export function OutreachMessageDrawer({
  isOpen,
  prospect,
  message,
  projectName,
  hypothesisStatement,
  isWorking = false,
  onClose,
  onSave,
  onNotice,
}: OutreachMessageDrawerProps) {
  const [subject, setSubject] = useState(
    message?.subject || `Exploring ${projectName} validation for ${prospect.company}`
  );
  const [body, setBody] = useState(
    message?.body ||
      `Hi ${prospect.suggestedBuyer || "Finance Operations"},\n\nWe are currently validating an operational solution for ${prospect.industry} teams focused on: "${hypothesisStatement}".\n\nWould you be open to a brief 10-minute feedback conversation on how ${prospect.company} handles this today?`
  );
  const [reviewState, setReviewState] = useState<"ready" | "needs_review" | "rejected" | "approved">(
    message?.reviewState ?? (prospect.state === "approved" ? "ready" : "needs_review")
  );
  const [riskReason, setRiskReason] = useState(message?.riskReason || "");

  if (!isOpen) return null;

  async function handleSaveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim() || !body.trim()) return;

    await onSave({
      id: message?.id,
      prospectId: prospect.id,
      subject: subject.trim(),
      body: body.trim(),
      reviewState,
      riskReason: riskReason.trim() || undefined,
    });
    onNotice?.("Outreach message draft saved.");
    onClose();
  }

  return (
    <Modal
      isOpen={isOpen}
      title={`Outreach message draft · ${prospect.company}`}
      subtitle={`Buyer role: ${prospect.suggestedBuyer} · Fit score: ${prospect.fitScore}/100`}
      onClose={onClose}
      maxWidth="680px"
    >
      <form onSubmit={handleSaveDraft} className="form-grid">
        {/* Risk Reason Banner if any */}
        {(riskReason || prospect.verificationState === "needs_review") && (
          <div
            style={{
              background: "rgba(255, 149, 0, 0.1)",
              border: "1px solid rgba(255, 149, 0, 0.3)",
              borderRadius: "10px",
              padding: "10px 14px",
              display: "flex",
              alignItems: "flex-start",
              gap: "10px",
              fontSize: "12.5px",
              color: "var(--ink)",
            }}
          >
            <AlertCircle size={16} color="var(--warn)" style={{ flexShrink: 0, marginTop: "2px" }} />
            <div>
              <strong style={{ color: "var(--warn)", display: "block" }}>Quality Risk Flag</strong>
              <span>{riskReason || "Low confidence synthetic contact. Verify recipient before sending."}</span>
            </div>
          </div>
        )}

        <label>
          <span>Subject Line</span>
          <input
            required
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="e.g. Quick question on invoice reconciliation"
          />
        </label>

        <label>
          <span>Message Body</span>
          <textarea
            required
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write personalized validation pitch..."
            style={{ fontFamily: "inherit", lineHeight: 1.5 }}
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
          <label>
            <span>Review State</span>
            <select
              value={reviewState}
              onChange={(e) => setReviewState(e.target.value as "ready" | "needs_review" | "rejected" | "approved")}
            >
              <option value="ready">Ready for Batch (Approved)</option>
              <option value="needs_review">Needs Review (Hold)</option>
              <option value="rejected">Rejected (Do Not Send)</option>
              <option value="approved">Approved & Sent</option>
            </select>
          </label>

          <label>
            <span>Risk Reason (Optional)</span>
            <input
              type="text"
              value={riskReason}
              onChange={(e) => setRiskReason(e.target.value)}
              placeholder="e.g. Needs contact verification"
            />
          </label>
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "14px" }}>
          <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
            Draft changes are persisted to project state.
          </span>
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" onClick={onClose} disabled={isWorking}>
              Cancel
            </button>
            <button type="submit" className="primary-action" disabled={isWorking}>
              {isWorking ? (
                <>
                  <Loader2 className="spin" size={14} /> Saving...
                </>
              ) : (
                <>
                  <Save size={14} /> Save Draft
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

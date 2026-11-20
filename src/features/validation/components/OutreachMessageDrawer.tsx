import { AlertCircle, Loader2, Save, Sparkles } from "lucide-react";
import { useState } from "react";
import { isGenericAudience } from "../../../domain/audience";
import type { OutreachMessage, OutreachMessageReviewState, Prospect } from "../../../domain/demand";
import type {
  DraftOutreachMessagePayload,
  DraftOutreachMessageResponse,
  OutreachTone,
  SaveOutreachMessagePayload,
} from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface OutreachMessageDrawerProps {
  isOpen: boolean;
  prospect: Prospect;
  message?: OutreachMessage;
  defaultCampaignId?: string;
  resolvedAudience?: string;
  projectName: string;
  hypothesisStatement: string;
  isWorking?: boolean;
  canEdit?: boolean;
  onClose: () => void;
  onSave: (payload: SaveOutreachMessagePayload) => Promise<void>;
  onDraftWithAi?: (payload: DraftOutreachMessagePayload) => Promise<DraftOutreachMessageResponse>;
  onNotice?: (msg: string) => void;
}

function buildSafeDefaultBody(
  prospect: Prospect,
  hypothesisStatement: string,
  resolvedAudience?: string
): string {
  const buyerGreeting =
    prospect.contacts?.[0]?.name?.trim() ||
    (prospect.suggestedBuyer && !isGenericAudience(prospect.suggestedBuyer)
      ? prospect.suggestedBuyer.trim()
      : "there");
  const rawIndustry = prospect.industry?.trim();
  const teamLabel =
    rawIndustry && !isGenericAudience(rawIndustry) && rawIndustry.toLowerCase() !== "general"
      ? `${rawIndustry} teams`
      : resolvedAudience && !isGenericAudience(resolvedAudience)
      ? resolvedAudience.trim()
      : "your team";
  const companyLabel = prospect.company?.trim() || "your organization";
  return `Hi ${buyerGreeting},\n\nWe are currently validating a solution for ${teamLabel} focused on: "${hypothesisStatement}".\n\nWould you be open to a brief 10-minute feedback conversation on how ${companyLabel} handles this today?`;
}

export function OutreachMessageDrawer({
  isOpen,
  prospect,
  message,
  defaultCampaignId,
  resolvedAudience,
  projectName,
  hypothesisStatement,
  isWorking = false,
  canEdit = true,
  onClose,
  onSave,
  onDraftWithAi,
  onNotice,
}: OutreachMessageDrawerProps) {
  const [subject, setSubject] = useState(
    message?.subject || `Exploring ${projectName} validation for ${prospect.company}`
  );
  const [body, setBody] = useState(
    message?.body || buildSafeDefaultBody(prospect, hypothesisStatement, resolvedAudience)
  );
  const [tone, setTone] = useState<OutreachTone>("consultative");
  const [isDraftingAi, setIsDraftingAi] = useState(false);
  const [reviewState, setReviewState] = useState<OutreachMessageReviewState>(
    message?.reviewState && message.reviewState !== "draft" ? message.reviewState : "approved"
  );
  const [riskReason, setRiskReason] = useState(message?.riskReason || "");
  const [saveError, setSaveError] = useState<string | null>(null);

  if (!isOpen) return null;

  async function handleGenerateWithAi() {
    if (!canEdit || !onDraftWithAi) return;
    setSaveError(null);
    setIsDraftingAi(true);
    try {
      const draft = await onDraftWithAi({
        tone,
        campaignId: message?.campaignId || defaultCampaignId || undefined,
      });
      if (draft.subject) setSubject(draft.subject);
      if (draft.body) setBody(draft.body);
      onNotice?.("Generated AI outreach draft.");
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not generate AI outreach draft.");
    } finally {
      setIsDraftingAi(false);
    }
  }

  async function handleSaveDraft(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit) return;
    if (!subject.trim() || !body.trim()) return;

    setSaveError(null);
    const effectiveReviewState: OutreachMessageReviewState =
      reviewState === "draft" ? "approved" : reviewState;
    try {
      await onSave({
        id: message?.id,
        prospectId: prospect.id,
        campaignId: message?.campaignId || defaultCampaignId || undefined,
        subject: subject.trim(),
        body: body.trim(),
        reviewState: effectiveReviewState,
        riskReason: riskReason.trim() || undefined,
      });
      onNotice?.("Outreach message draft saved and approved.");
      onClose();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Could not save outreach message.");
    }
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
        {saveError && <p role="alert">{saveError}</p>}
        {onDraftWithAi && (
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              gap: "8px",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "10px 12px",
              borderRadius: "10px",
              background: "var(--surface-subtle)",
              border: "1px solid var(--line)",
            }}
          >
            <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12.5px", margin: 0 }}>
              <span>AI Tone</span>
              <select
                aria-label="AI Tone"
                disabled={!canEdit || isWorking || isDraftingAi}
                value={tone}
                onChange={(e) => setTone(e.target.value as OutreachTone)}
              >
                <option value="consultative">Consultative</option>
                <option value="direct">Direct</option>
                <option value="curious">Curious</option>
              </select>
            </label>
            <button
              type="button"
              onClick={() => void handleGenerateWithAi()}
              disabled={!canEdit || isWorking || isDraftingAi}
              style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}
            >
              {isDraftingAi ? (
                <>
                  <Loader2 className="spin" size={14} /> Generating...
                </>
              ) : (
                <>
                  <Sparkles size={14} /> Generate with AI
                </>
              )}
            </button>
          </div>
        )}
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
            readOnly={!canEdit}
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
            readOnly={!canEdit}
            required
            rows={8}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Write personalized validation pitch..."
            style={{ fontFamily: "inherit", lineHeight: 1.5 }}
          />
        </label>

        <label>
          <span>Review State</span>
          <select
            disabled={!canEdit}
            value={reviewState}
            onChange={(e) => setReviewState(e.target.value as OutreachMessageReviewState)}
          >
            <option value="approved">Approved (Ready for Batch)</option>
            <option value="draft">Draft (Auto-approves on save)</option>
            <option value="needs_review">Needs Review (Hold)</option>
            <option value="rejected">Rejected (Do Not Send)</option>
          </select>
        </label>

        <details
          style={{
            background: "var(--surface-subtle)",
            padding: "8px 12px",
            borderRadius: "8px",
            border: "1px solid var(--line)",
          }}
        >
          <summary style={{ cursor: "pointer", fontSize: "12px", fontWeight: 600, color: "var(--muted)" }}>
            Risk note &amp; delivery hold reason (optional)
          </summary>
          <div style={{ marginTop: "8px" }}>
            <label>
              <span>Risk Reason (Optional)</span>
              <input
            readOnly={!canEdit}
                type="text"
                value={riskReason}
                onChange={(e) => setRiskReason(e.target.value)}
                placeholder="e.g. Needs contact verification"
              />
            </label>
          </div>
        </details>

        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "14px" }}>
          <span style={{ fontSize: "11.5px", color: "var(--muted)" }}>
            Saving automatically marks draft messages as approved for batch dispatch.
          </span>
          <div style={{ display: "flex", gap: "10px" }}>
            <button type="button" onClick={onClose} disabled={isWorking}>
              Cancel
            </button>
            <button type="submit" className="primary-action" disabled={isWorking || !canEdit}>
              {isWorking ? (
                <>
                  <Loader2 className="spin" size={14} /> Saving...
                </>
              ) : (
                <>
                  <Save size={14} /> Save &amp; Approve Draft
                </>
              )}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

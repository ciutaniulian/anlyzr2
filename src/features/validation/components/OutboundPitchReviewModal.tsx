import { Mail, Send, Sparkles } from "lucide-react";
import { useState } from "react";
import type { Prospect } from "../../../domain/demand";
import { Button } from "../../../components/ui/Button";
import { Modal } from "../../../components/ui/Modal";

export type PitchTemplateId = "pilot_offer" | "problem_interview" | "manual_audit";

export interface OutboundPitchDispatchPayload {
  templateId: PitchTemplateId;
  subjectTemplate: string;
  bodyTemplate: string;
  interpolatedMessages: Array<{ prospectId: string; subject: string; body: string }>;
}

interface OutboundPitchReviewModalProps {
  isOpen: boolean;
  selectedProspects: Prospect[];
  projectName: string;
  hypothesisStatement: string;
  isWorking?: boolean;
  canEdit?: boolean;
  onClose: () => void;
  onConfirmDispatch: (payload: OutboundPitchDispatchPayload) => Promise<void>;
}

const TEMPLATE_OPTIONS: Array<{
  id: PitchTemplateId;
  label: string;
  buildSubject: (projectName: string) => string;
  buildBody: (projectName: string, hypothesisStatement: string) => string;
}> = [
  {
    id: "pilot_offer",
    label: "Pilot Offer",
    buildSubject: (projectName) => `Pilot invitation: {{company}} x ${projectName}`,
    buildBody: (projectName, hypothesisStatement) =>
      `Hi {{contact}},\n\nWe are opening 3 early-access pilot slots for ${projectName} focused on: "${hypothesisStatement}".\n\nGiven {{company}}'s operations, would you be open to exploring a zero-risk pilot offer this month?`,
  },
  {
    id: "problem_interview",
    label: "15-min Problem Interview",
    buildSubject: () => "Quick 15-min question for {{company}}",
    buildBody: (_projectName, hypothesisStatement) =>
      `Hi {{contact}},\n\nWe are researching how teams like {{company}} handle "${hypothesisStatement}".\n\nNothing to sell — do you have 15 minutes this week for a brief problem interview?`,
  },
  {
    id: "manual_audit",
    label: "Manual Audit",
    buildSubject: () => "Complimentary workflow audit for {{company}}",
    buildBody: (_projectName, hypothesisStatement) =>
      `Hi {{contact}},\n\nWe put together a manual workflow audit around "${hypothesisStatement}" tailored for {{company}}.\n\nWould you like me to send over the findings for your review?`,
  },
];

// eslint-disable-next-line react-refresh/only-export-components
export function resolveProspectContactName(prospect: Prospect): string {
  const firstContactName = prospect.contacts?.[0]?.name?.trim();
  if (firstContactName && firstContactName !== "Synthetic contact") {
    return firstContactName;
  }
  return prospect.suggestedBuyer || "Decision Maker";
}

// eslint-disable-next-line react-refresh/only-export-components
export function interpolatePitchTokens(template: string, prospect: Prospect): string {
  const contactName = resolveProspectContactName(prospect);
  return template
    .replaceAll("{{company}}", prospect.company)
    .replaceAll("{{contact}}", contactName);
}

export function OutboundPitchReviewModal({
  isOpen,
  selectedProspects,
  projectName,
  hypothesisStatement,
  isWorking = false,
  canEdit = true,
  onClose,
  onConfirmDispatch,
}: OutboundPitchReviewModalProps) {
  const defaultTemplate = TEMPLATE_OPTIONS[0];
  const [templateId, setTemplateId] = useState<PitchTemplateId>(defaultTemplate.id);
  const [subjectTemplate, setSubjectTemplate] = useState(() =>
    defaultTemplate.buildSubject(projectName)
  );
  const [bodyTemplate, setBodyTemplate] = useState(() =>
    defaultTemplate.buildBody(projectName, hypothesisStatement)
  );
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const previewProspect = selectedProspects[0];
  const previewSubject = previewProspect
    ? interpolatePitchTokens(subjectTemplate, previewProspect)
    : subjectTemplate;
  const previewBody = previewProspect
    ? interpolatePitchTokens(bodyTemplate, previewProspect)
    : bodyTemplate;

  function handleSelectTemplate(nextId: PitchTemplateId) {
    const matched = TEMPLATE_OPTIONS.find((item) => item.id === nextId);
    if (!matched) return;
    setTemplateId(nextId);
    setSubjectTemplate(matched.buildSubject(projectName));
    setBodyTemplate(matched.buildBody(projectName, hypothesisStatement));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canEdit || selectedProspects.length === 0) return;
    if (!subjectTemplate.trim() || !bodyTemplate.trim()) return;

    setError(null);
    const interpolatedMessages = selectedProspects.map((prospect) => ({
      prospectId: prospect.id,
      subject: interpolatePitchTokens(subjectTemplate.trim(), prospect),
      body: interpolatePitchTokens(bodyTemplate.trim(), prospect),
    }));

    try {
      await onConfirmDispatch({
        templateId,
        subjectTemplate: subjectTemplate.trim(),
        bodyTemplate: bodyTemplate.trim(),
        interpolatedMessages,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not dispatch batch outreach.");
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title="Review & Tweak Outbound Pitch"
      subtitle={`Personalizing cold outreach for ${selectedProspects.length} selected lead${selectedProspects.length === 1 ? "" : "s"}`}
      onClose={onClose}
      maxWidth="720px"
    >
      <form onSubmit={handleSubmit} className="form-grid" style={{ gap: "14px" }}>
        {error && <p role="alert">{error}</p>}

        {/* Template Picker */}
        <div>
          <span
            style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              fontSize: "12px",
              fontWeight: 600,
              color: "var(--muted)",
              marginBottom: "8px",
            }}
          >
            <Sparkles size={13} color="var(--accent)" /> Select Outreach Template
          </span>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {TEMPLATE_OPTIONS.map((tpl) => {
              const isActive = templateId === tpl.id;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  aria-pressed={isActive}
                  className={isActive ? "btn-primary" : "btn-secondary"}
                  style={{
                    fontSize: "12px",
                    padding: "6px 12px",
                    transition: "all 0.2s ease",
                  }}
                  onClick={() => handleSelectTemplate(tpl.id)}
                  disabled={!canEdit || isWorking}
                >
                  {tpl.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Subject Line */}
        <label>
          <span>Subject Line</span>
          <input
            type="text"
            aria-label="Subject Line"
            required
            readOnly={!canEdit}
            value={subjectTemplate}
            onChange={(e) => setSubjectTemplate(e.target.value)}
            placeholder="Subject with {{company}} or {{contact}} tokens"
          />
        </label>

        {/* Editable Body with Token Interpolation */}
        <label>
          <span style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>Pitch Body</span>
            <small style={{ color: "var(--muted)", fontWeight: 500 }}>
              Tokens: <code>{"{{company}}"}</code>, <code>{"{{contact}}"}</code>
            </small>
          </span>
          <textarea
            aria-label="Pitch Body"
            required
            readOnly={!canEdit}
            rows={6}
            value={bodyTemplate}
            onChange={(e) => setBodyTemplate(e.target.value)}
            style={{ fontFamily: "inherit", lineHeight: 1.5 }}
          />
        </label>

        {/* Interpolated Preview for First Selected Prospect */}
        {previewProspect && (
          <div
            style={{
              padding: "12px 14px",
              borderRadius: "10px",
              border: "1px solid var(--line)",
              background: "var(--surface-subtle)",
              display: "grid",
              gap: "6px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "11.5px", fontWeight: 700, color: "var(--accent)" }}>
              <Mail size={13} />
              <span>Preview for {previewProspect.company} ({resolveProspectContactName(previewProspect)})</span>
            </div>
            <div style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--ink)" }}>
              {previewSubject}
            </div>
            <pre
              style={{
                margin: 0,
                fontFamily: "inherit",
                fontSize: "12px",
                color: "var(--muted)",
                whiteSpace: "pre-wrap",
                lineHeight: 1.45,
              }}
            >
              {previewBody}
            </pre>
          </div>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px" }}>
          <Button type="button" variant="secondary" onClick={onClose} disabled={isWorking}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            icon={<Send size={14} />}
            disabled={!canEdit || isWorking || selectedProspects.length === 0}
          >
            {isWorking ? "Dispatching..." : "Confirm & Dispatch Batch Outreach"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

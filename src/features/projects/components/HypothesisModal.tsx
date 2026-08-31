import { useState } from "react";
import type { BusinessHypothesis, HypothesisCategory, HypothesisStatus } from "../../../domain/project";
import type { CreateHypothesisPayload, UpdateHypothesisPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface HypothesisModalProps {
  isOpen: boolean;
  hypothesis?: BusinessHypothesis;
  defaultTargetCustomer?: string;
  isWorking?: boolean;
  onClose: () => void;
  onSubmit: (payload: CreateHypothesisPayload | UpdateHypothesisPayload) => Promise<void>;
}

export function HypothesisModal({
  isOpen,
  hypothesis,
  defaultTargetCustomer = "",
  isWorking = false,
  onClose,
  onSubmit,
}: HypothesisModalProps) {
  const isEditing = Boolean(hypothesis);
  const [category, setCategory] = useState<HypothesisCategory>(hypothesis?.category ?? "problem");
  const [statement, setStatement] = useState(hypothesis?.statement ?? "");
  const [targetCustomer, setTargetCustomer] = useState(hypothesis?.targetCustomer ?? defaultTargetCustomer);
  const [unresolvedQuestion, setUnresolvedQuestion] = useState(hypothesis?.unresolvedQuestion ?? "");
  const [status, setStatus] = useState<HypothesisStatus>(hypothesis?.status ?? "untested");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!statement.trim() || !targetCustomer.trim() || !unresolvedQuestion.trim()) return;

    if (isEditing) {
      await onSubmit({
        category,
        statement: statement.trim(),
        targetCustomer: targetCustomer.trim(),
        unresolvedQuestion: unresolvedQuestion.trim(),
        status,
      });
    } else {
      await onSubmit({
        category,
        statement: statement.trim(),
        targetCustomer: targetCustomer.trim(),
        unresolvedQuestion: unresolvedQuestion.trim(),
        initialStatus: status,
      });
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      title={isEditing ? "Edit hypothesis" : "New business hypothesis"}
      subtitle="Ground your validation tests in explicit, testable assumptions."
      onClose={onClose}
      maxWidth="580px"
    >
      <form onSubmit={handleSubmit} className="form-grid">
        <label>
          <span>Hypothesis Category</span>
          <select value={category} onChange={(e) => setCategory(e.target.value as HypothesisCategory)}>
            <option value="problem">Problem (Urgency & Pain)</option>
            <option value="demand">Demand (Market Interest & Signups)</option>
            <option value="willingness_to_pay">Willingness to Pay (Pricing & Budget)</option>
            <option value="acquisition">Acquisition (Channel & Distribution)</option>
            <option value="positioning">Positioning (Differentiation & Narrative)</option>
          </select>
        </label>

        <label>
          <span>Hypothesis Statement</span>
          <textarea
            required
            rows={3}
            value={statement}
            onChange={(e) => setStatement(e.target.value)}
            placeholder="e.g. Construction controllers will adopt automated invoice reconciliation to cut 3 days from month-end close."
          />
        </label>

        <label>
          <span>Target Customer / Segment</span>
          <input
            required
            value={targetCustomer}
            onChange={(e) => setTargetCustomer(e.target.value)}
            placeholder="e.g. Regional commercial construction controllers"
          />
        </label>

        <label>
          <span>Biggest Unresolved Question</span>
          <textarea
            required
            rows={2}
            value={unresolvedQuestion}
            onChange={(e) => setUnresolvedQuestion(e.target.value)}
            placeholder="e.g. Will subcontractors submit lien waivers through an automated workflow?"
          />
        </label>

        <label>
          <span>Validation Status</span>
          <select value={status} onChange={(e) => setStatus(e.target.value as HypothesisStatus)}>
            <option value="untested">Untested</option>
            <option value="weak">Weak Signal</option>
            <option value="supported">Supported by Evidence</option>
            <option value="contradicted">Contradicted</option>
            <option value="invalidated">Invalidated</option>
          </select>
        </label>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" onClick={onClose} disabled={isWorking}>
            Cancel
          </button>
          <button type="submit" className="primary-action" disabled={isWorking}>
            {isWorking ? "Saving..." : isEditing ? "Save changes" : "Create hypothesis"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

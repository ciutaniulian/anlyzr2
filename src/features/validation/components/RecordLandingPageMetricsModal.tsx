import { useState } from "react";
import type { EvidenceDimension, EvidenceStatus } from "../../../domain/evidence";
import type { LandingMetricsPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface RecordLandingPageMetricsModalProps {
  isOpen: boolean;
  pageTitle: string;
  hypothesisStatement: string;
  pricingSignal: string;
  isWorking: boolean;
  onClose: () => void;
  onSubmit: (payload: LandingMetricsPayload) => Promise<void>;
}

export function RecordLandingPageMetricsModal({
  isOpen,
  pageTitle,
  hypothesisStatement,
  pricingSignal,
  isWorking,
  onClose,
  onSubmit,
}: RecordLandingPageMetricsModalProps) {
  const [visitors, setVisitors] = useState("200");
  const [signups, setSignups] = useState("14");
  const [status, setStatus] = useState<EvidenceStatus>("verified");
  const [dimension, setDimension] = useState<EvidenceDimension>(pricingSignal ? "willingness_to_pay" : "demand");
  const [claimText, setClaimText] = useState(
    `Landing page test for "${pageTitle}" yielded 14 signups from 200 visitors (7.0% conversion rate).`
  );
  const [notes, setNotes] = useState("");

  const numVisitors = parseInt(visitors, 10) || 0;
  const numSignups = parseInt(signups, 10) || 0;
  const rate = numVisitors > 0 ? ((numSignups / numVisitors) * 100).toFixed(1) : "0.0";

  const handleVisitorsChange = (val: string) => {
    setVisitors(val);
    const v = parseInt(val, 10) || 0;
    const s = parseInt(signups, 10) || 0;
    const r = v > 0 ? ((s / v) * 100).toFixed(1) : "0.0";
    setClaimText(`Landing page test for "${pageTitle}" yielded ${s} signups from ${v} visitors (${r}% conversion rate).`);
  };

  const handleSignupsChange = (val: string) => {
    setSignups(val);
    const v = parseInt(visitors, 10) || 0;
    const s = parseInt(val, 10) || 0;
    const r = v > 0 ? ((s / v) * 100).toFixed(1) : "0.0";
    setClaimText(`Landing page test for "${pageTitle}" yielded ${s} signups from ${v} visitors (${r}% conversion rate).`);
  };

  return (
    <Modal
      isOpen={isOpen}
      title="Record page results"
      subtitle={`Hypothesis: "${hypothesisStatement}"`}
      onClose={onClose}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          await onSubmit({
            visitors: numVisitors,
            signups: numSignups,
            status,
            dimension,
            claimText: claimText.trim(),
            notes: notes.trim() || undefined,
          });
        }}
        className="form-grid"
      >
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <label>
            <span>Visitors</span>
            <input
              type="number"
              min="0"
              required
              value={visitors}
              onChange={(e) => handleVisitorsChange(e.target.value)}
            />
          </label>

          <label>
            <span>Signups</span>
            <input
              type="number"
              min="0"
              required
              value={signups}
              onChange={(e) => handleSignupsChange(e.target.value)}
            />
          </label>
        </div>

        <div style={{ background: "var(--surface-subtle)", padding: "12px 16px", borderRadius: "8px", border: "1px solid var(--line)" }}>
          <div style={{ fontSize: "13px", color: "var(--ink)", fontWeight: 600 }}>
            Conversion: <span style={{ color: "var(--accent)" }}>{rate}%</span>
          </div>
          <p style={{ fontSize: "12px", color: "var(--muted)", margin: "4px 0 0 0" }}>
            Choose whether this supports the hypothesis.
          </p>
        </div>

        <label>
          <span>Evidence claim</span>
          <textarea
            rows={2}
            required
            value={claimText}
            onChange={(e) => setClaimText(e.target.value)}
          />
        </label>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "16px" }}>
          <label>
            <span>Status</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as EvidenceStatus)}
            >
              <option value="verified">Verified</option>
              <option value="contradictory">Contradictory</option>
              <option value="unverified">Unverified</option>
            </select>
          </label>

          <label>
            <span>Dimension</span>
            <select
              value={dimension}
              onChange={(e) => setDimension(e.target.value as EvidenceDimension)}
            >
              <option value="demand">Demand</option>
              <option value="willingness_to_pay">Willingness to pay</option>
              <option value="customer_problem">Customer Problem Urgency</option>
              <option value="positioning">Positioning</option>
            </select>
          </label>
        </div>

        <label>
          <span>Notes</span>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. 3 visitors mentioned they want integration with Procore before committing to a pilot."
          />
        </label>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" onClick={onClose} disabled={isWorking}>
            Cancel
          </button>
          <button type="submit" className="primary-action" disabled={isWorking}>
            Save evidence
          </button>
        </div>
      </form>
    </Modal>
  );
}

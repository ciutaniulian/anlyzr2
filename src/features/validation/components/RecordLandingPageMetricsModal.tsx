import { useEffect, useState } from "react";
import type { EvidenceDimension, EvidenceStatus } from "../../../domain/evidence";
import type { LandingMetricsPayload } from "../../../services/contracts";
import { Modal } from "../../../components/ui/Modal";

interface RecordLandingPageMetricsModalProps {
  isOpen: boolean;
  pageTitle: string;
  hypothesisStatement: string;
  pricingSignal: string;
  initialVisitors?: number;
  initialSignups?: number;
  isWorking: boolean;
  onClose: () => void;
  onSubmit: (payload: LandingMetricsPayload) => Promise<void>;
}

function buildDefaultClaim(pageTitle: string, visitors: number, signups: number): string {
  const rate = visitors > 0 ? ((signups / visitors) * 100).toFixed(1) : "0.0";
  return `Landing page test for "${pageTitle}" yielded ${signups} signups from ${visitors} visitors (${rate}% conversion rate).`;
}

function deriveEvidenceStatus(visitors: number, signups: number): EvidenceStatus {
  const rate = visitors > 0 ? (signups / visitors) * 100 : 0;
  if (rate >= 5 && signups >= 3) {
    return "verified";
  }
  if (visitors >= 30 && rate < 2) {
    return "contradictory";
  }
  return "unverified";
}

export function RecordLandingPageMetricsModal({
  isOpen,
  pageTitle,
  hypothesisStatement,
  pricingSignal,
  initialVisitors,
  initialSignups,
  isWorking,
  onClose,
  onSubmit,
}: RecordLandingPageMetricsModalProps) {
  const defaultVisitors = initialVisitors && initialVisitors > 0 ? initialVisitors : 200;
  const defaultSignups = initialSignups && initialSignups > 0 ? initialSignups : 14;

  const [visitors, setVisitors] = useState(String(defaultVisitors));
  const [signups, setSignups] = useState(String(defaultSignups));
  const [status, setStatus] = useState<EvidenceStatus>(() =>
    deriveEvidenceStatus(defaultVisitors, defaultSignups)
  );
  const [dimension, setDimension] = useState<EvidenceDimension>(
    pricingSignal ? "willingness_to_pay" : "demand"
  );
  const [claimText, setClaimText] = useState(() =>
    buildDefaultClaim(pageTitle, defaultVisitors, defaultSignups)
  );
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    const v = initialVisitors && initialVisitors > 0 ? initialVisitors : 200;
    const s = initialSignups && initialSignups > 0 ? initialSignups : 14;
    setVisitors(String(v));
    setSignups(String(s));
    setStatus(deriveEvidenceStatus(v, s));
    setDimension(pricingSignal ? "willingness_to_pay" : "demand");
    setClaimText(buildDefaultClaim(pageTitle, v, s));
  }, [isOpen, initialVisitors, initialSignups, pageTitle, pricingSignal]);

  const numVisitors = parseInt(visitors, 10) || 0;
  const numSignups = parseInt(signups, 10) || 0;
  const rate = numVisitors > 0 ? ((numSignups / numVisitors) * 100).toFixed(1) : "0.0";
  const autoClaimText = buildDefaultClaim(pageTitle, numVisitors, numSignups);

  const handleVisitorsChange = (val: string) => {
    setVisitors(val);
    const v = parseInt(val, 10) || 0;
    const s = parseInt(signups, 10) || 0;
    setStatus(deriveEvidenceStatus(v, s));
    setClaimText(buildDefaultClaim(pageTitle, v, s));
  };

  const handleSignupsChange = (val: string) => {
    setSignups(val);
    const v = parseInt(visitors, 10) || 0;
    const s = parseInt(val, 10) || 0;
    setStatus(deriveEvidenceStatus(v, s));
    setClaimText(buildDefaultClaim(pageTitle, v, s));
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
          const finalClaim = claimText.trim() || autoClaimText;
          await onSubmit({
            visitors: numVisitors,
            signups: numSignups,
            status,
            dimension,
            claimText: finalClaim,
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
          <div style={{ fontSize: "13px", color: "var(--ink)", fontWeight: 600, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span>
              Conversion: <span style={{ color: "var(--accent)" }}>{rate}%</span>
            </span>
            <span className={`status status-${status === "verified" ? "promising" : status === "contradictory" ? "weak" : "unknown"}`} style={{ fontSize: "11px" }}>
              Auto-calibrated: {status}
            </span>
          </div>
          <p style={{ fontSize: "12px", color: "var(--muted)", margin: "4px 0 0 0" }}>
            Evidence claim and verification status auto-sync from your conversion numbers.
          </p>
        </div>

        <label>
          <span>Evidence claim</span>
          <textarea
            rows={2}
            value={claimText}
            placeholder={autoClaimText}
            onChange={(e) => setClaimText(e.target.value)}
          />
        </label>

        <details
          style={{
            background: "var(--surface-subtle)",
            padding: "10px 14px",
            borderRadius: "8px",
            border: "1px solid var(--line)",
          }}
        >
          <summary style={{ cursor: "pointer", fontSize: "12.5px", fontWeight: 600, color: "var(--ink)" }}>
            Advanced evidence calibration
          </summary>
          <div className="form-grid" style={{ marginTop: "12px" }}>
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
                  <option value="differentiation">Differentiation / Positioning</option>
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
          </div>
        </details>

        <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" className="btn-secondary" onClick={onClose} disabled={isWorking}>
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

